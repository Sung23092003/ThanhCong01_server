import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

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
process.env.UPLOADS_DIR = './uploads-test-r2';
// R2 cấu hình đầy đủ nhưng dùng credential giả + fake client bên dưới.
process.env.R2_ACCOUNT_ID = 'test-account-id';
process.env.R2_ACCESS_KEY_ID = 'test-access-key';
process.env.R2_SECRET_ACCESS_KEY = 'test-secret-key';
process.env.R2_BUCKET_NAME = 'nha-thiep-online';
process.env.R2_PUBLIC_URL = 'https://cdn.nhathieponline.com';
process.env.R2_REGION = 'auto';

const { default: sequelize } = await import('../src/config/database.js');
const models = await import('../src/models/index.js');
await import('../src/models/index.js');
const { seedDatabase } = await import('../src/seeders/seed.js');
const { default: app } = await import('../src/app.js');
const { default: request } = await import('supertest');
const { __setS3ClientForTests } = await import('../src/config/r2.js');
const { default: env } = await import('../src/config/env.js');

const MediaFile =
  models.MediaFile ||
  (await import('../src/models/mediaFile.model.js')).default;
const User = models.User;

// Fake S3 client: ghi nhận command, lưu object trong Map, có cờ giả lập lỗi.
const fakeR2 = {
  store: new Map(),
  calls: [],
  failPut: false,
  failDelete: false,
  async send(command) {
    const name = command.constructor.name;
    const input = command.input || {};
    this.calls.push({ name, input });

    if (name === 'PutObjectCommand') {
      if (this.failPut) throw new Error('fake R2 put failed');
      this.store.set(input.Key, {
        body: Buffer.from(input.Body || ''),
        contentType: input.ContentType,
        bucket: input.Bucket,
      });
      return {};
    }
    if (name === 'DeleteObjectCommand') {
      if (this.failDelete) throw new Error('fake R2 delete failed');
      this.store.delete(input.Key);
      return {};
    }
    if (name === 'DeleteObjectsCommand') {
      if (this.failDelete) throw new Error('fake R2 delete failed');
      const keys = (input.Delete?.Objects || []).map((obj) => obj.Key);
      for (const key of keys) this.store.delete(key);
      return { Deleted: keys.map((Key) => ({ Key })), Errors: [] };
    }
    if (name === 'CopyObjectCommand') {
      const sourceKey = decodeURIComponent(
        String(input.CopySource || '').split('/').slice(1).join('/'),
      );
      const source = this.store.get(sourceKey);
      if (!source) throw new Error('fake R2 copy source not found');
      this.store.set(input.Key, { ...source });
      return {};
    }
    throw new Error(`fake R2: unsupported command ${name}`);
  },
};

__setS3ClientForTests(fakeR2);

const loginAdmin = async () => {
  const response = await request(app)
    .post('/api/v1/user/login')
    .send({ user_name: 'admin', password: 'Admin@123456' });
  assert.equal(response.status, 200);
  return response.body.Authorization;
};

const registerUser = async (email) => {
  const response = await request(app)
    .post('/api/v1/user/register')
    .send({ email, password: 'User@123456', first_name: 'Test', last_name: 'User' });
  assert.equal(response.status, 200, JSON.stringify(response.body));
  return { token: response.body.Authorization, uuid: response.body.data.uuid };
};

const presign = async (token, payload) =>
  request(app).post('/api/v1/system/upload').set('Authorization', token).send(payload);

const putBytes = async (presignBody, bytes, contentType = 'image/png') => {
  const uploadPath = new URL(presignBody.data.upload_url).pathname;
  return request(app).put(uploadPath).set('Content-Type', contentType).send(bytes);
};

before(async () => {
  await sequelize.sync({ force: true });
  await seedDatabase();
});

after(async () => {
  __setS3ClientForTests(null);
  await sequelize.close();
  await fs.rm('./uploads-test-r2', { recursive: true, force: true });
});

test('R2 mode: presign URL, upload, confirm, list, delete end-to-end (mock R2)', async () => {
  assert.equal(env.storage.driver, 'r2');
  const token = await loginAdmin();
  const folder = `r2-test-${Date.now()}`;

  const presigned = await presign(token, {
    name: 'cover.png',
    ext: 'png',
    folder,
    size: 14,
  });
  assert.equal(presigned.status, 200, JSON.stringify(presigned.body));
  const fileKey = presigned.body.data.file_key;
  assert.ok(fileKey.startsWith(`${folder}/`));
  assert.equal(
    presigned.body.data.final_url,
    `https://cdn.nhathieponline.com/${fileKey}`,
  );

  const uploaded = await putBytes(presigned.body, Buffer.from('fake-r2-bytes'));
  assert.equal(uploaded.status, 200, JSON.stringify(uploaded.body));
  assert.equal(uploaded.body.url, `https://cdn.nhathieponline.com/${fileKey}`);
  assert.equal(uploaded.body.final_url, uploaded.body.url);

  const stored = fakeR2.store.get(fileKey);
  assert.ok(stored, 'object phải nằm trên R2');
  assert.equal(stored.bucket, 'nha-thiep-online');
  assert.equal(stored.contentType, 'image/png');
  assert.equal(stored.body.toString(), 'fake-r2-bytes');

  // Không ghi file mới xuống ổ cứng VPS.
  await assert.rejects(
    fs.stat(path.join(env.uploads.absoluteDir, fileKey)),
    /ENOENT/,
  );

  const confirmed = await request(app)
    .post('/api/v1/system/confirmUpload')
    .set('Authorization', token)
    .send({ file_key: fileKey, name: 'cover' });
  assert.equal(confirmed.status, 200);

  const listed = await request(app)
    .get(`/api/v1/system/listFiles?folder=${encodeURIComponent(folder)}`)
    .set('Authorization', token);
  assert.equal(listed.body.data.length, 1);
  assert.equal(listed.body.data[0].url, `https://cdn.nhathieponline.com/${fileKey}`);

  const folders = await request(app)
    .get('/api/v1/system/folder')
    .set('Authorization', token);
  assert.equal(folders.status, 200);
  assert.ok(folders.body.data.some((entry) => entry.folder === folder));

  const deleted = await request(app)
    .post('/api/v1/system/deleteFile')
    .set('Authorization', token)
    .send({ file_key: fileKey });
  assert.equal(deleted.status, 200, JSON.stringify(deleted.body));
  assert.equal(fakeR2.store.has(fileKey), false, 'object R2 phải bị xóa');
  assert.equal(
    await MediaFile.findOne({ where: { file_key: fileKey } }),
    null,
    'metadata phải bị xóa sau khi object R2 xóa thành công',
  );
});

test('R2 put failure: không đánh dấu uploaded, token còn dùng lại được', async () => {
  const token = await loginAdmin();
  const folder = `r2-fail-${Date.now()}`;
  const presigned = await presign(token, { ext: 'png', folder, size: 5 });
  assert.equal(presigned.status, 200);
  const fileKey = presigned.body.data.file_key;

  fakeR2.failPut = true;
  const failed = await putBytes(presigned.body, Buffer.from('12345'));
  assert.notEqual(failed.status, 200);

  const row = await MediaFile.findOne({ where: { file_key: fileKey } });
  assert.ok(row);
  assert.equal(row.status, 'pending');
  assert.ok(row.upload_token, 'token phải giữ nguyên để retry');
  assert.equal(fakeR2.store.has(fileKey), false);

  fakeR2.failPut = false;
  const retried = await putBytes(presigned.body, Buffer.from('12345'));
  assert.equal(retried.status, 200, JSON.stringify(retried.body));
  assert.ok(fakeR2.store.has(fileKey));
});

test('R2 delete failure: giữ nguyên metadata và object', async () => {
  const token = await loginAdmin();
  const folder = `r2-delfail-${Date.now()}`;
  const presigned = await presign(token, { ext: 'png', folder, size: 3 });
  const fileKey = presigned.body.data.file_key;
  const uploaded = await putBytes(presigned.body, Buffer.from('abc'));
  assert.equal(uploaded.status, 200);

  fakeR2.failDelete = true;
  const failed = await request(app)
    .post('/api/v1/system/deleteFile')
    .set('Authorization', token)
    .send({ file_key: fileKey });
  assert.notEqual(failed.status, 200);
  fakeR2.failDelete = false;

  assert.ok(
    await MediaFile.findOne({ where: { file_key: fileKey } }),
    'metadata không được xóa khi R2 delete thất bại',
  );
  assert.ok(fakeR2.store.has(fileKey));
});

test('upload errors: quá dung lượng 1 file và token hết hạn', async () => {
  const token = await loginAdmin();

  const tooLarge = await presign(token, {
    ext: 'png',
    folder: 'wedding',
    size: env.uploads.maxBytes + 1,
  });
  assert.notEqual(tooLarge.status, 200);
  assert.match(JSON.stringify(tooLarge.body), /file\.too\.large/);

  const presigned = await presign(token, { ext: 'png', folder: 'wedding', size: 4 });
  assert.equal(presigned.status, 200);
  const fileKey = presigned.body.data.file_key;
  await MediaFile.update(
    { upload_expires_at: new Date(Date.now() - 1000) },
    { where: { file_key: fileKey } },
  );
  const expired = await putBytes(presigned.body, Buffer.from('1234'));
  assert.notEqual(expired.status, 200);
  assert.match(JSON.stringify(expired.body), /upload\.expired/);
  assert.equal(fakeR2.store.has(fileKey), false);
});

test('quyền truy cập: user khác không xóa/nhìn thấy file của admin; quota tính đúng', async () => {
  const adminToken = await loginAdmin();
  const other = await registerUser('other-r2@test.local');

  const folder = `r2-owner-${Date.now()}`;
  const presigned = await presign(adminToken, { ext: 'png', folder, size: 6 });
  const fileKey = presigned.body.data.file_key;
  assert.equal((await putBytes(presigned.body, Buffer.from('secret'))).status, 200);

  const crossDelete = await request(app)
    .post('/api/v1/system/deleteFile')
    .set('Authorization', other.token)
    .send({ file_key: fileKey });
  assert.equal(crossDelete.status, 404);
  assert.ok(fakeR2.store.has(fileKey));

  const otherList = await request(app)
    .get(`/api/v1/system/listFiles?folder=${encodeURIComponent(folder)}`)
    .set('Authorization', other.token);
  assert.equal(otherList.body.data.length, 0);

  // Quota: pending hết hạn không tính; uploaded chiếm quá hạn mức thì presign bị chặn.
  // User thường (role user) hạn mức 100MB.
  await MediaFile.create({
    file_key: 'wedding/expired-pending.png',
    folder: 'wedding',
    ext: 'png',
    size: 200 * 1024 * 1024,
    status: 'pending',
    upload_token: 'expired-token-for-quota-test',
    upload_expires_at: new Date(Date.now() - 1000),
    uploaded_by_uuid: other.uuid,
  });
  const okPresign = await presign(other.token, { ext: 'png', folder: 'wedding', size: 1024 });
  assert.equal(okPresign.status, 200, JSON.stringify(okPresign.body));

  await MediaFile.create({
    file_key: 'wedding/quota-filled.png',
    folder: 'wedding',
    ext: 'png',
    size: 101 * 1024 * 1024,
    status: 'uploaded',
    uploaded_at: new Date(),
    uploaded_by_uuid: other.uuid,
  });
  const blocked = await presign(other.token, { ext: 'png', folder: 'wedding', size: 1024 });
  assert.notEqual(blocked.status, 200);
  assert.match(JSON.stringify(blocked.body), /file\.storage\.limit\.exceeded/);
});

test('tương thích file local cũ: file còn trên VPS vẫn trả URL /uploads và đọc được', async () => {
  const token = await loginAdmin();
  const admin = await User.findOne({ where: { email: 'admin@test.local' } });
  const legacyKey = `wedding/legacy-${Date.now()}.png`;
  const legacyAbsolute = path.join(env.uploads.absoluteDir, legacyKey);
  await fs.mkdir(path.dirname(legacyAbsolute), { recursive: true });
  await fs.writeFile(legacyAbsolute, Buffer.from('legacy-bytes'));

  await MediaFile.create({
    file_key: legacyKey,
    folder: 'wedding',
    ext: 'png',
    size: 12,
    status: 'uploaded',
    mime_type: 'image/png',
    uploaded_at: new Date(),
    uploaded_by_uuid: admin.uuid,
  });

  const listed = await request(app)
    .get('/api/v1/system/listFiles?folder=wedding&limit=100')
    .set('Authorization', token);
  assert.equal(listed.status, 200);
  const entry = listed.body.data.find((f) => f.file_key === legacyKey);
  assert.ok(entry, 'file cũ phải xuất hiện trong danh sách');
  assert.match(entry.url, /\/uploads\/wedding\/legacy-/);

  const served = await request(app).get(new URL(entry.url).pathname);
  assert.equal(served.status, 200);
  const servedBody = Buffer.isBuffer(served.body)
    ? served.body.toString()
    : served.text;
  assert.equal(servedBody, 'legacy-bytes');
});
