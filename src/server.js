import app from './app.js';
import env from './config/env.js';
import sequelize from './config/database.js';
import './models/index.js';
import { seedDatabase } from './seeders/seed.js';

const start = async () => {
  try {
    await sequelize.authenticate();
    console.log(`[db] connected (${env.db.dialect})`);

    if (env.db.dialect === 'sqlite') {
      // WAL allows readers and a writer to work concurrently; busy_timeout
      // avoids transient SQLITE_BUSY errors on parallel public requests.
      await sequelize.query('PRAGMA journal_mode = WAL;');
      await sequelize.query('PRAGMA busy_timeout = 5000;');
      console.log('[db] sqlite journal_mode=WAL, busy_timeout=5000');
    }

    if (env.db.autoSync) {
      await sequelize.sync();
      console.log('[db] synchronized');
    }

    if (env.db.seedOnStart) {
      const result = await seedDatabase({ seedWeddingTemplates: env.db.seedWeddingTemplates });
      console.log('[db] seeded', result);
    }

    const server = app.listen(env.port, '127.0.0.1', () => {
      console.log(`[server] ${env.appName} listening on 127.0.0.1:${env.port}`);
      console.log(`[server] environment: ${env.nodeEnv}`);
    });

    const shutdown = async (signal) => {
      console.log(`\n[server] received ${signal}, shutting down...`);
      server.close(async () => {
        await sequelize.close();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    console.error('[server] failed to start', error);
    process.exit(1);
  }
};

start();
