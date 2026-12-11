import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { openDatabase } from "./db/client.js";
import { getSigningSecret } from "./middleware/auth.js";
import { createModelRegistry, type ModelRegistry } from "./services/modelRegistry.js";

async function start() {
  const config = loadConfig();
  const db = openDatabase(config.databasePath);
  let registry: ModelRegistry | undefined;
  const close = () => {
    registry?.close();
    if (db.open) db.close();
  };
  try {
    registry = await createModelRegistry(db, {
      providerOrigins: config.providerOrigins,
      releasePhase: config.modelReleasePhase,
      watch: process.env.NODE_ENV !== "production" && import.meta.url.endsWith(".ts"),
    });
    const app = createApp(config, db, getSigningSecret(config), registry);
    const server = app.listen(config.port, config.host, () => {
      console.log(`Zenith Chat backend listening on ${config.host}:${config.port}`);
    });
    server.once("error", (error: NodeJS.ErrnoException) => {
      close();
      console.error(`Could not start the backend (${error.code ?? error.name}).`);
      process.exitCode = 1;
    });

    function stop() {
      process.removeListener("SIGINT", stop);
      process.removeListener("SIGTERM", stop);
      const timeout = setTimeout(() => server.closeAllConnections(), 5000).unref();
      server.close((error) => {
        clearTimeout(timeout);
        close();
        if (error) process.exitCode = 1;
      });
    }
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
  } catch (error) {
    close();
    throw error;
  }
}

try {
  await start();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Could not start the backend.");
  process.exitCode = 1;
}
