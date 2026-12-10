import fs from 'node:fs';
import path from 'node:path';
import { Sequelize } from 'sequelize';
import env, { SERVER_ROOT } from './env.js';

const dialect = String(env.db.dialect || 'sqlite').toLowerCase();
const commonOptions = {
  dialect,
  logging: env.db.logging ? (message) => console.log(`[sql] ${message}`) : false,
  define: {
    underscored: true,
    freezeTableName: true,
  },
  pool: {
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
  retry: {
    max: 5,
    match: [/SQLITE_BUSY/, /SQLITE_LOCKED/],
  },
};

let sequelize;

if (dialect === 'sqlite') {
  const storage = env.db.storage === ':memory:'
    ? ':memory:'
    : path.resolve(SERVER_ROOT, env.db.storage);
  if (storage !== ':memory:') {
    fs.mkdirSync(path.dirname(storage), { recursive: true });
  }
  sequelize = new Sequelize({
    ...commonOptions,
    storage,
  });
} else {
  sequelize = new Sequelize(env.db.name, env.db.user, env.db.password, {
    ...commonOptions,
    host: env.db.host,
    port: env.db.port,
    dialectOptions: dialect === 'mysql' || dialect === 'mariadb'
      ? { charset: 'utf8mb4', dateStrings: true, typeCast: true }
      : undefined,
    timezone: '+07:00',
  });
}

export default sequelize;
