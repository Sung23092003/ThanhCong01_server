import test, { after } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.DB_DIALECT = 'sqlite';
process.env.DB_STORAGE = ':memory:';
process.env.DB_AUTO_SYNC = 'false';
process.env.DB_SEED_ON_START = 'false';
process.env.JWT_SECRET = 'test-access-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
process.env.JWT_EXPIRES_IN = '1h';
process.env.JWT_REFRESH_EXPIRES_IN = '30d';
process.env.CORS_ORIGINS = 'http://localhost:3000,https://nhathieponline.com';
process.env.FRONTEND_URL = 'http://localhost:3000';

const { default: sequelize } = await import('../src/config/database.js');
const { default: app } = await import('../src/app.js');
const { default: request } = await import('supertest');

after(async () => {
  await sequelize.close();
});

test('CORS allows dynamic invitation subdomains', async () => {
  const origin = 'http://thiep-cuoi.localhost:3000';
  const response = await request(app)
    .get('/api/v1/health')
    .set('Origin', origin);

  assert.equal(response.status, 200);
  assert.equal(response.headers['access-control-allow-origin'], origin);
});

test('CORS allows subdomains of configured production domains', async () => {
  const origin = 'https://thiep-cuoi.nhathieponline.com';
  const response = await request(app)
    .get('/api/v1/health')
    .set('Origin', origin);

  assert.equal(response.status, 200);
  assert.equal(response.headers['access-control-allow-origin'], origin);
});

test('CORS does not turn unknown origins into a 500 response', async () => {
  const response = await request(app)
    .get('/api/v1/health')
    .set('Origin', 'https://evil.example');

  assert.notEqual(response.status, 500);
  assert.equal(response.headers['access-control-allow-origin'], undefined);
});
