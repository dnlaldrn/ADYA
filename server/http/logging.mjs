const allowedEvents = new Set([
  "query_failed",
  "unsupported_classification",
  "service_unavailable",
  "invalid_request",
  "started",
  "live_feed_unavailable",
  "lpa_check_failed",
  "lpa_alert_sent",
  "email_send_failed",
]);
export function createLogger(
  sink = (entry) => console.log(JSON.stringify(entry)),
) {
  return {
    event(name, fields = {}) {
      if (!allowedEvents.has(name)) return;
      const entry = { event: name };
      for (const key of ["releaseId", "componentId", "feed"])
        if (
          typeof fields[key] === "string" &&
          /^[A-Za-z0-9][A-Za-z0-9._-]{0,159}$/.test(fields[key])
        )
          entry[key] = fields[key];
      sink(entry);
    },
  };
}
