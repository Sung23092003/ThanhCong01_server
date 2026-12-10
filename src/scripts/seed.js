import sequelize from '../config/database.js';
import '../models/index.js';
import { seedDatabase } from '../seeders/seed.js';

const run = async () => {
  await sequelize.authenticate();
  const result = await seedDatabase();
  console.log('[db] seed completed', result);
  await sequelize.close();
};

run().catch((error) => {
  console.error('[db] seed failed', error);
  process.exit(1);
});
