import { createPool } from "./db/pool.mjs";
import { createStore } from "./hazards/store.mjs";
import { createApp, askOllama } from "./http/app.mjs";
import { createAlertStore } from "./alerts/store.mjs";
import { emailSenderFromEnv } from "./live/email.mjs";
import { fetchText } from "./live/cache.mjs";
import { startLpaAlerts } from "./live/lpa-alerts.mjs";
import { createLogger } from "./http/logging.mjs";
import { readFile } from "node:fs/promises";
import { createDemoStore, buildDemoManifest } from "./hazards/demo-store.mjs";
const logger = createLogger();
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = "postgresql://localhost:5432/nonexistent";
}
try {
  const pool = createPool();
  pool.on("error", () => logger.event("service_unavailable"));
  let store = createStore(pool);
  if (
    process.env.ADYA_DEMO_RELEASE_ID ||
    process.env.ADYA_DEMO_PRODUCT_REPORT
  ) {
    if (
      !process.env.ADYA_DEMO_RELEASE_ID ||
      !process.env.ADYA_DEMO_PRODUCT_REPORT
    )
      throw Error("Both explicit demo settings required");
    const products = JSON.parse(
      await readFile(process.env.ADYA_DEMO_PRODUCT_REPORT, "utf8"),
    );
    const context = await store.getReleaseContext(
      process.env.ADYA_DEMO_RELEASE_ID,
      ["accepted"],
    );
    const manifest = buildDemoManifest(context, products);
    store = await createDemoStore(store, {
      releaseId: process.env.ADYA_DEMO_RELEASE_ID,
      manifest,
    });
  }
  let alertStore, sendEmail, stopAlerts = () => {};
  const sender = emailSenderFromEnv(process.env);
  if (
    process.env.LPA_ALERTS_ENABLED === "true" &&
    sender &&
    process.env.PUBLIC_BASE_URL
  ) {
    alertStore = createAlertStore(pool);
    sendEmail = sender;
  }
  const app = createApp({ store, logger, alertStore, sendEmail });
  if (alertStore)
    stopAlerts = startLpaAlerts({
      fetchText: (url) => fetchText(url),
      store: alertStore,
      askModel: askOllama,
      sendEmail,
      logger,
      baseUrl: process.env.PUBLIC_BASE_URL,
    });
  app.listen(
    Number(process.env.PORT ?? 3001),
    process.env.HOST ?? "127.0.0.1",
    () => logger.event("started"),
  );
  for (const signal of ["SIGTERM", "SIGINT"])
    process.once(signal, () => {
      stopAlerts();
      app.close(async () => {
        await pool.end();
      });
    });
} catch (err) {
  console.error("ADYA service cannot start: required database configuration is unavailable.", err);
  process.exitCode = 1;
}
