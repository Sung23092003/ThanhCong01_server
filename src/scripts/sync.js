import sequelize from '../config/database.js';
import '../models/index.js';
import { seedDatabase } from '../seeders/seed.js';
import env from '../config/env.js';

const run = async () => {
  await sequelize.authenticate();
  console.log(`[db] connected (${env.db.dialect})`);
  await sequelize.sync({ alter: false });
  console.log('[db] schema synchronized');
  const result = await seedDatabase({ seedWeddingTemplates: env.db.seedWeddingTemplates });
  console.log('[db] seed completed', result);
  await sequelize.close();
};

run().catch((error) => {
  console.error('[db] sync failed', error);
  process.exit(1);
});
