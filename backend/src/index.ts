import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { openDatabase } from "./db/client.js";
import { getSigningSecret } from "./middleware/auth.js";

function start() {
  const config = loadConfig();
  const secret = getSigningSecret(config);
  const db = openDatabase(config.databasePath);
  try {
    const app = createApp(config, db, secret);
    const server = app.listen(config.port, config.host, () => {
      console.log(`Zenith Chat backend listening on ${config.host}:${config.port}`);
    });
    server.once("error", (error: NodeJS.ErrnoException) => {
      db.close();
      console.error(`Could not start the backend (${error.code ?? error.name}).`);
      process.exitCode = 1;
    });

    function stop() {
      process.removeListener("SIGINT", stop);
      process.removeListener("SIGTERM", stop);
      const timeout = setTimeout(() => server.closeAllConnections(), 5000).unref();
      server.close((error) => {
        clearTimeout(timeout);
        if (db.open) db.close();
        if (error) process.exitCode = 1;
      });
    }
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
  } catch (error) {
    db.close();
    throw error;
  }
}

try {
  start();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Could not start the backend.");
  process.exitCode = 1;
}
