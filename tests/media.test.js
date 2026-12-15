import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

process.env.NODE_ENV = 'test';
process.env.DB_DIALECT = 'sqlite';
process.env.DB_STORAGE = ':memory:';
process.env.DB_AUTO_SYNC = 'false';
process.env.DB_SEED_ON_START = 'false';
process.env.JWT_SECRET = 'test-access-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
process.env.JWT_EXPIRES_IN = '1h';
process.env.JWT_REFRESH_EXPIRES_IN = '30d';
process.env.BCRYPT_ROUNDS = '4';
process.env.ADMIN_EMAIL = 'admin@test.local';
process.env.ADMIN_USER_NAME = 'admin';
process.env.ADMIN_PASSWORD = 'Admin@123456';
process.env.FIRST_USER_IS_ADMIN = 'true';
process.env.UPLOADS_DIR = './uploads-test';
// Test này kiểm tra LOCAL storage: xóa trắng R2_* để dotenv không nạp
// key thật từ server/.env của máy dev (gán '' thay vì delete để dotenv
// không ghi đè).
for (const key of [
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET_NAME',
  'R2_ENDPOINT',
  'R2_PUBLIC_URL',
  'R2_REGION',
]) {
  process.env[key] = '';
}

const { default: sequelize } = await import('../src/config/database.js');
await import('../src/models/index.js');
const { seedDatabase } = await import('../src/seeders/seed.js');
const { default: app } = await import('../src/app.js');
const { default: request } = await import('supertest');

const loginAdmin = async () => {
  const response = await request(app)
    .post('/api/v1/user/login')
    .send({ user_name: 'admin', password: 'Admin@123456' });
  assert.equal(response.status, 200);
  return response.body.Authorization;
};

before(async () => {
  await sequelize.sync({ force: true });
  await seedDatabase();
});

after(async () => {
  await sequelize.close();
  await fs.rm('./uploads-test', { recursive: true, force: true });
});

test('local media upload, listing, folders and deletion work end-to-end', async () => {
  const token = await loginAdmin();
  const folder = `test-folder-${Date.now()}`;

  const presign = await request(app)
    .post('/api/v1/system/upload')
    .set('Authorization', token)
    .send({
      name: 'test-image.png',
      ext: 'png',
      folder,
      size: 16,
    });

  assert.equal(presign.status, 200);
  assert.equal(presign.body.status, true);
  assert.ok(presign.body.data.file_key.startsWith(`${folder}/`));
  assert.match(presign.body.data.final_url, /^http:\/\/127\.0\.0\.1:\d+\/uploads\//);
  assert.match(presign.body.data.upload_url, /\/api\/v1\/system\/upload\//);

  const uploadPath = new URL(presign.body.data.upload_url).pathname;
  const uploaded = await request(app)
    .put(uploadPath)
    .set('Content-Type', 'image/png')
    .send(Buffer.from('fake-image-bytes'));

  assert.equal(uploaded.status, 200);
  assert.equal(uploaded.body.status, true);
  assert.equal(uploaded.body.file_key, presign.body.data.file_key);
  assert.equal(uploaded.body.size, 16);

  const confirmed = await request(app)
    .post('/api/v1/system/confirmUpload')
    .set('Authorization', token)
    .send({
      file_key: presign.body.data.file_key,
      name: 'test-image',
    });

  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.name, 'test-image');
  assert.ok(confirmed.body.url.startsWith('http://'));

  const staticFile = await request(app).get(
    new URL(confirmed.body.url).pathname,
  );
  assert.equal(staticFile.status, 200);

  const listed = await request(app)
    .get(`/api/v1/system/listFiles?folder=${encodeURIComponent(folder)}`)
    .set('Authorization', token);

  assert.equal(listed.status, 200);
  assert.equal(listed.body.data.length, 1);
  assert.equal(listed.body.data[0].file_key, presign.body.data.file_key);
  assert.equal(listed.body.data[0].file_name, 'test-image');
  assert.ok(listed.body.pagination.total >= 1);

  const folders = await request(app)
    .get('/api/v1/system/folder')
    .set('Authorization', token);
  assert.equal(folders.status, 200);
  assert.ok(folders.body.data.some((entry) => entry.folder === folder));

  const childFolder = `${folder}/child`;
  const createdFolder = await request(app)
    .post('/api/v1/system/folder')
    .set('Authorization', token)
    .send({ folder: childFolder });
  assert.equal(createdFolder.status, 200);
  assert.equal(createdFolder.body.folder, childFolder);

  const renamedFolder = await request(app)
    .put('/api/v1/system/folder')
    .set('Authorization', token)
    .send({ old_folder: childFolder, new_folder: `${folder}/child-renamed` });
  assert.equal(renamedFolder.status, 200);
  assert.equal(renamedFolder.body.folder, `${folder}/child-renamed`);

  const deletedFile = await request(app)
    .post('/api/v1/system/deleteFile')
    .set('Authorization', token)
    .send({ file_key: presign.body.data.file_key });
  assert.equal(deletedFile.status, 200);
  assert.equal(deletedFile.body.deleted, true);

  const listedAfterDelete = await request(app)
    .get(`/api/v1/system/listFiles?folder=${encodeURIComponent(folder)}`)
    .set('Authorization', token);
  assert.equal(listedAfterDelete.body.data.length, 0);

  const deletedFolder = await request(app)
    .delete('/api/v1/system/folder')
    .set('Authorization', token)
    .send({ folder });
  assert.equal(deletedFolder.status, 200);
  assert.equal(deletedFolder.body.deleted, true);
});
