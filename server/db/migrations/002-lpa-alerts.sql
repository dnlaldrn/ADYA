CREATE TABLE IF NOT EXISTS email_subscribers (
  email text PRIMARY KEY,
  language text NOT NULL CHECK (language IN ('en','fil')),
  verified_at timestamptz NOT NULL,
  unsubscribe_token text UNIQUE NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS email_codes (
  email text NOT NULL,
  code_hash text NOT NULL,
  language text NOT NULL CHECK (language IN ('en','fil')),
  expires_at timestamptz NOT NULL,
  attempts int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS email_codes_email_created_idx ON email_codes (email, created_at);
CREATE TABLE IF NOT EXISTS lpa_state (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  issued_at timestamptz NOT NULL,
  inside_count int NOT NULL
);
