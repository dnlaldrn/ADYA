// Brevo's free plan sends 300 emails a day: at most 50 codes plus one alert to at most 250 subscribers fits.
export function createAlertStore(pool, { globalDailyCap = 50, maxSubscribers = 250 } = {}) {
  // One global lock (not per address) so the caps below can't be raced past; requests are rare and short.
  const lock = (client) => client.query("SELECT pg_advisory_xact_lock(hashtext('adya_email_alerts'))");
  // Existing subscribers may always re-verify (e.g. to change language).
  const isFull = async (client, email) => {
    const { rows } = await client.query(
      "SELECT count(*)::int AS n, coalesce(bool_or(email=$1), false) AS mine FROM email_subscribers",
      [email],
    );
    return rows[0].n >= maxSubscribers && !rows[0].mine;
  };
  return {
    async requestCode(email, codeHash, language, now) {
      // created_at is set from `now` so the hourly and daily windows follow the caller's clock.
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await lock(client);
        let result = "full";
        if (!(await isFull(client, email))) {
          await client.query("DELETE FROM email_codes WHERE created_at <= $1::timestamptz - interval '1 day'", [now]);
          const { rows } = await client.query(
            "SELECT count(*) FILTER (WHERE email=$1 AND created_at > $2::timestamptz - interval '1 hour')::int AS n, count(*)::int AS total FROM email_codes",
            [email, now],
          );
          result = "rate_limited";
          if (rows[0].n < 3 && rows[0].total < globalDailyCap) {
            await client.query(
              "INSERT INTO email_codes (email, code_hash, language, expires_at, created_at) VALUES ($1,$2,$3,$4::timestamptz + interval '10 minutes',$4)",
              [email, codeHash, language, now],
            );
            result = "ok";
          }
        }
        await client.query("COMMIT");
        return result;
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      } finally {
        client.release();
      }
    },
    async verifyCode(email, codeHash, token, now) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await lock(client);
        const { rows } = await client.query(
          "SELECT ctid, code_hash, language, attempts FROM email_codes WHERE email=$1 AND expires_at > $2 ORDER BY created_at DESC LIMIT 1 FOR UPDATE",
          [email, now],
        );
        const code = rows[0]?.attempts < 5 ? rows[0] : undefined; // newest code dead => no fallback to older ones
        let result = "invalid";
        if (code && code.code_hash === codeHash) {
          result = "full";
          if (!(await isFull(client, email))) {
            await client.query(
              "INSERT INTO email_subscribers (email, language, verified_at, unsubscribe_token) VALUES ($1,$2,$3,$4) ON CONFLICT (email) DO UPDATE SET language=EXCLUDED.language, verified_at=EXCLUDED.verified_at", // re-verify keeps the token already emailed out
              [email, code.language, now, token],
            );
            // Spent codes stay (marked dead) so they still count toward the daily cap.
            await client.query("UPDATE email_codes SET attempts = 5 WHERE email=$1", [email]);
            result = "ok";
          }
        } else if (code) {
          await client.query("UPDATE email_codes SET attempts = attempts + 1 WHERE ctid=$1", [code.ctid]);
        }
        await client.query("COMMIT");
        return result;
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      } finally {
        client.release();
      }
    },
    async unsubscribe(token) {
      await pool.query("DELETE FROM email_subscribers WHERE unsubscribe_token=$1", [token]);
    },
    async verifiedSubscribers() {
      const { rows } = await pool.query(
        "SELECT email, language, unsubscribe_token FROM email_subscribers",
      );
      return rows.map((r) => ({ email: r.email, language: r.language, unsubscribeToken: r.unsubscribe_token }));
    },
    async getLpaState() {
      const { rows } = await pool.query("SELECT issued_at, inside_count FROM lpa_state");
      return rows[0]
        ? { issuedAt: rows[0].issued_at.toISOString(), insideCount: rows[0].inside_count }
        : null;
    },
    async setLpaState({ issuedAt, insideCount }) {
      await pool.query(
        "INSERT INTO lpa_state (id, issued_at, inside_count) VALUES (true,$1,$2) ON CONFLICT (id) DO UPDATE SET issued_at=EXCLUDED.issued_at, inside_count=EXCLUDED.inside_count",
        [issuedAt, insideCount],
      );
    },
  };
}
