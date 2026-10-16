import { createPool } from "./db/pool.mjs";
import { createStore } from "./hazards/store.mjs";
import { createApp } from "./http/app.mjs";
import { createLogger } from "./http/logging.mjs";
import { readFile } from "node:fs/promises";
import { createDemoStore } from "./hazards/demo-store.mjs";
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
    const manifest = {
      releaseId: context.releaseId,
      publishedAt: products.generatedAt,
      pilotBoundary: {
        datasetId: context.boundaryRecord.datasetId,
        datasetVersion: context.boundaryRecord.datasetVersion,
        source: context.boundaryRecord.source,
        product: products.boundaryProduct,
      },
      hazards: products.hazardPackages,
      updateWarning: null,
    };
    store = await createDemoStore(store, {
      releaseId: process.env.ADYA_DEMO_RELEASE_ID,
      manifest,
    });
  }
  const app = createApp({ store, logger });
  app.listen(
    Number(process.env.PORT ?? 3001),
    process.env.HOST ?? "127.0.0.1",
    () => logger.event("started"),
  );
  for (const signal of ["SIGTERM", "SIGINT"])
    process.once(signal, () => {
      app.close(async () => {
        await pool.end();
      });
    });
} catch (err) {
  console.error("ADYA service cannot start: required database configuration is unavailable.", err);
  process.exitCode = 1;
}
