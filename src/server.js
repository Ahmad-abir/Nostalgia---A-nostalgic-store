import {env} from './config/env.js';
import { pool, checkDatabaseConnection } from './db/pool.js';
import app from './app.js';

let server;

async function start() {
  try {
    await checkDatabaseConnection();
    console.log(`Connected to PostgreSQL database "${env.db.database}"`);

    server = app.listen(env.port, () => {
      console.log(`Server running on http://localhost:${env.port} (${env.nodeEnv})`);
    });
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
}

async function shutdown(signal) {
  console.log(`${signal} received. Shutting down gracefully...`);
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await pool.end();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

start();