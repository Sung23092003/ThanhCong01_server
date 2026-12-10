import sequelize from '../config/database.js';
import '../models/index.js';
import { seedDatabase } from '../seeders/seed.js';

const run = async () => {
  await sequelize.authenticate();
  console.log('[db] dropping all tables...');
  await sequelize.sync({ force: true });
  console.log('[db] schema recreated');
  const result = await seedDatabase();
  console.log('[db] seed completed', result);
  await sequelize.close();
};

run().catch((error) => {
  console.error('[db] reset failed', error);
  process.exit(1);
});
