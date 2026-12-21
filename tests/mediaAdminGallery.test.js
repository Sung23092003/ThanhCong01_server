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
process.env.UPLOADS_DIR = './uploads-test-admin-gallery';
// Test này kiểm tra LOCAL storage: xóa trắng R2_* như media.test.js.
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
  return response.body;
};

const uploadAsUser = async (token, folder) => {
  const presign = await request(app)
    .post('/api/v1/system/upload')
    .set('Authorization', token)
    .send({ name: 'user-photo.png', ext: 'png', folder, size: 16 });
  assert.equal(presign.status, 200);

  const uploadPath = new URL(presign.body.data.upload_url).pathname;
  const uploaded = await request(app)
    .put(uploadPath)
    .set('Content-Type', 'image/png')
    .send(Buffer.from('fake-image-bytes'));
  assert.equal(uploaded.status, 200);

  const confirmed = await request(app)
    .post('/api/v1/system/confirmUpload')
    .set('Authorization', token)
    .send({ file_key: presign.body.data.file_key, name: 'user-photo' });
  assert.equal(confirmed.status, 200);
  return presign.body.data.file_key;
};

before(async () => {
  await sequelize.sync({ force: true });
  await seedDatabase();
});

after(async () => {
  await sequelize.close();
  await fs.rm('./uploads-test-admin-gallery', { recursive: true, force: true });
});

test('admin can list and delete a specific user album files', async () => {
  const adminLogin = await loginAdmin();
  const adminToken = adminLogin.Authorization;
  const adminUuid = adminLogin.data.uuid;

  const register = await request(app)
    .post('/api/v1/user/register')
    .send({
      email: 'album-owner@test.local',
      password: 'User@123456',
      first_name: 'Album',
      last_name: 'Owner',
    });
  assert.equal(register.status, 200);
  const userToken = register.body.Authorization;
  const userUuid = register.body.data.uuid;
  assert.ok(userUuid);

  const folder = `album-admin-${Date.now()}`;
  const fileKey = await uploadAsUser(userToken, folder);

  // Admin lọc theo user_uuid: chỉ thấy file của user đó trong album.
  const filtered = await request(app)
    .get(`/api/v1/system/listFiles?folder=${encodeURIComponent(folder)}&user_uuid=${userUuid}`)
    .set('Authorization', adminToken);
  assert.equal(filtered.status, 200);
  assert.equal(filtered.body.data.length, 1);
  assert.equal(filtered.body.data[0].file_key, fileKey);
  assert.equal(filtered.body.data[0].uploaded_by_uuid, userUuid);

  // Admin không lọc: vẫn thấy file (admin không bị giới hạn theo owner).
  const unfiltered = await request(app)
    .get(`/api/v1/system/listFiles?folder=${encodeURIComponent(folder)}`)
    .set('Authorization', adminToken);
  assert.equal(unfiltered.status, 200);
  assert.ok(unfiltered.body.data.some((file) => file.file_key === fileKey));

  // User thường không dùng được user_uuid của người khác để vượt phạm vi của mình.
  const spoofed = await request(app)
    .get(`/api/v1/system/listFiles?folder=${encodeURIComponent(folder)}&user_uuid=${adminUuid}`)
    .set('Authorization', userToken);
  assert.equal(spoofed.status, 200);
  assert.ok(
    spoofed.body.data.every((file) => file.uploaded_by_uuid === userUuid),
    'non-admin must stay scoped to own files',
  );

  // Admin xem thư mục album theo user.
  const folders = await request(app)
    .get(`/api/v1/system/folder?user_uuid=${userUuid}`)
    .set('Authorization', adminToken);
  assert.equal(folders.status, 200);
  assert.ok(folders.body.data.some((entry) => entry.folder === folder));

  // File trong album con: lọc theo folder là tiền tố toàn cây thư mục.
  const childKey = await uploadAsUser(userToken, `${folder}/child`);
  const subtree = await request(app)
    .get(`/api/v1/system/listFiles?folder=${encodeURIComponent(folder)}&user_uuid=${userUuid}`)
    .set('Authorization', adminToken);
  assert.equal(subtree.status, 200);
  assert.equal(subtree.body.data.length, 2);
  assert.equal(subtree.body.pagination.total, 2);

  // used_size trong profile được tính động từ MediaFile (2 file × 16 bytes).
  const profile = await request(app)
    .get('/api/v1/user/profile')
    .set('Authorization', userToken);
  assert.equal(profile.status, 200);
  assert.equal(profile.body.used_size, 32);
  assert.equal(profile.body.features.limits.used_size, 32);

  // Admin xóa file của user.
  const deleted = await request(app)
    .post('/api/v1/system/deleteFile')
    .set('Authorization', adminToken)
    .send({ file_key: fileKey });
  assert.equal(deleted.status, 200);
  assert.equal(deleted.body.deleted, true);

  const deletedChild = await request(app)
    .post('/api/v1/system/deleteFile')
    .set('Authorization', adminToken)
    .send({ file_key: childKey });
  assert.equal(deletedChild.status, 200);
  assert.equal(deletedChild.body.deleted, true);

  const afterDelete = await request(app)
    .get(`/api/v1/system/listFiles?folder=${encodeURIComponent(folder)}&user_uuid=${userUuid}`)
    .set('Authorization', adminToken);
  assert.equal(afterDelete.body.data.length, 0);

  const profileAfter = await request(app)
    .get('/api/v1/user/profile')
    .set('Authorization', userToken);
  assert.equal(profileAfter.body.used_size, 0);
});
