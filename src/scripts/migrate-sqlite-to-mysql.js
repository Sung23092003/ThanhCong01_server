// Copy toàn bộ dữ liệu từ SQLite (server/data/nhathieponline.sqlite) sang MySQL.
// Chạy sau khi .env đã trỏ DB_DIALECT=mysql:
//   node src/scripts/migrate-sqlite-to-mysql.js
// Script tự tạo schema (sequelize.sync) nếu chưa có, xóa dữ liệu cũ trong
// MySQL của các bảng có mặt ở SQLite rồi insert lại. Nên chạy khi backend tắt.
import path from 'node:path';
import sqlite3 from 'sqlite3';
import mysql from 'mysql2/promise';
import sequelize from '../config/database.js';
import '../models/index.js';
import env, { SERVER_ROOT } from '../config/env.js';

const BATCH_SIZE = 10;

const allAsync = (db, sql, params = []) =>
  new Promise((resolve, reject) => {
    db.all(sql, params, (error, rows) => (error ? reject(error) : resolve(rows)));
  });

function normalizeValue(value, columnType) {
  if (value === null || value === undefined || Buffer.isBuffer(value)) return value;
  if (typeof value !== 'string') return value;

  if (columnType === 'date') {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : value;
  }

  if (columnType === 'datetime' || columnType === 'timestamp') {
    // SQLite lưu dạng "2026-11-04 00:38:52.863 +00:00" — MySQL không nhận hậu tố offset.
    const match = value.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(\.\d+)?/);
    if (match) return `${match[1]} ${match[2]}${match[3] || ''}`;
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return `${value} 00:00:00`;
  }

  return value;
}

const run = async () => {
  if (env.db.dialect !== 'mysql' && env.db.dialect !== 'mariadb') {
    throw new Error(`DB_DIALECT hiện là "${env.db.dialect}". Hãy đặt DB_DIALECT=mysql trong .env trước khi migrate.`);
  }
  const sqlitePath = path.resolve(SERVER_ROOT, env.db.storage);
  console.log(`[migrate] source sqlite: ${sqlitePath}`);
  console.log(`[migrate] target mysql: ${env.db.host}:${env.db.port}/${env.db.name}`);

  await sequelize.sync({ alter: false });
  console.log('[migrate] schema synchronized');

  const sqliteDb = new sqlite3.Database(sqlitePath, sqlite3.OPEN_READONLY);
  // HTML thiệp dạng LONGTEXT có thể vài trăm KB/dòng: tăng giới hạn packet
  // cho connection mới (MySQL local mặc định có thể chỉ 1MB/16MB).
  const bootstrap = await mysql.createConnection({
    host: env.db.host, port: env.db.port, user: env.db.user, password: env.db.password, database: env.db.name,
  });
  await bootstrap.query('SET GLOBAL max_allowed_packet = 268435456');
  await bootstrap.end();
  const connection = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: env.db.name,
    charset: 'utf8mb4',
  });

  try {
    await connection.query('SET FOREIGN_KEY_CHECKS = 0');
    const sqliteTables = await allAsync(
      sqliteDb,
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    );

    for (const { name: table } of sqliteTables) {
      const [columnRows] = await connection.query(
        "SELECT COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION",
        [env.db.name, table],
      );
      if (!columnRows.length) {
        console.warn(`[migrate] skip "${table}": không có bảng tương ứng trong MySQL`);
        continue;
      }
      const mysqlColumns = columnRows.map((row) => row.COLUMN_NAME);
      const columnTypes = Object.fromEntries(columnRows.map((row) => [row.COLUMN_NAME, row.DATA_TYPE]));
      const sqliteColumns = mysqlColumns.filter((column) =>
        // kiểm tra cột có tồn tại trong sqlite bằng PRAGMA bên dưới (lọc sau)
        column,
      );

      const pragma = await allAsync(sqliteDb, `PRAGMA table_info("${table}")`);
      const sqliteColumnNames = new Set(pragma.map((row) => row.name));
      const columns = sqliteColumns.filter((column) => sqliteColumnNames.has(column));
      if (!columns.length) continue;

      await connection.query(`DELETE FROM \`${table}\``);

      const placeholders = `(${columns.map(() => '?').join(', ')})`;
      const insertSql = `INSERT INTO \`${table}\` (${columns.map((c) => `\`${c}\``).join(', ')}) VALUES ${placeholders}`;
      let offset = 0;
      let copied = 0;
      for (;;) {
        // eslint-disable-next-line no-await-in-loop
        const rows = await allAsync(sqliteDb, `SELECT * FROM "${table}" LIMIT ? OFFSET ?`, [BATCH_SIZE, offset]);
        if (!rows.length) break;

        const values = [];
        for (const row of rows) {
          for (const column of columns) values.push(normalizeValue(row[column], columnTypes[column]));
        }
        const tuples = Array.from({ length: rows.length }, () => placeholders).join(', ');
        // eslint-disable-next-line no-await-in-loop
        await connection.query(insertSql.replace(placeholders, tuples), values);
        copied += rows.length;
        offset += rows.length;
      }
      console.log(`[migrate] ${table}: copied ${copied} rows`);
    }
    await connection.query('SET FOREIGN_KEY_CHECKS = 1');
    console.log('[migrate] done');
  } finally {
    sqliteDb.close();
    await connection.end();
    await sequelize.close();
  }
};

run().catch((error) => {
  console.error('[migrate] failed', error);
  process.exit(1);
});
