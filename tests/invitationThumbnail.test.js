import test, { before, after } from 'node:test';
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
process.env.BCRYPT_ROUNDS = '4';
process.env.ADMIN_EMAIL = 'admin@test.local';
process.env.ADMIN_USER_NAME = 'admin';
process.env.ADMIN_PASSWORD = 'Admin@123456';
process.env.FIRST_USER_IS_ADMIN = 'true';
process.env.UPLOADS_DIR = './uploads-test-thumb-check';
for (const key of ['R2_ACCOUNT_ID','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY','R2_BUCKET_NAME','R2_ENDPOINT','R2_PUBLIC_URL','R2_REGION']) process.env[key] = '';

const { default: sequelize } = await import('../src/config/database.js');
await import('../src/models/index.js');
const { seedDatabase } = await import('../src/seeders/seed.js');
const { default: app } = await import('../src/app.js');
const { default: request } = await import('supertest');

before(async () => {
  await sequelize.sync({ force: true });
  await seedDatabase();
});
after(async () => { await sequelize.close(); });

test('thumbnail flow: create from template, publish with custom thumbnail, read back', async () => {
  const login = await request(app).post('/api/v1/user/login').send({ user_name: 'admin', password: 'Admin@123456' });
  assert.equal(login.status, 200);
  const adminToken = login.body.Authorization;

  // Admin tạo template có thumbnail riêng
  const tplRes = await request(app).post('/api/v1/wedding/templates').set('Authorization', adminToken).send({
    name: 'Mẫu Thumb Test',
    slug: 'mau-thumb-test',
    thumbnail_url: 'https://cdn.example.com/template-thumb.jpg',
    html_template: '<html><head><title>T</title></head><body>hi</body></html>',
    is_premium: false,
    price: 0,
  });
  assert.equal(tplRes.status, 201);
  const template = tplRes.body.data?.template || tplRes.body.data || tplRes.body;
  const templateId = template.id;
  assert.ok(templateId, 'template id missing');

  // User đăng ký + tạo thiệp từ mẫu
  const register = await request(app).post('/api/v1/user/register').send({
    email: 'thumb@test.local', password: 'User@123456', first_name: 'Thumb', last_name: 'User',
  });
  assert.equal(register.status, 200);
  const userToken = register.body.Authorization;

  const createRes = await request(app).post('/api/v1/wedding/invitations').set('Authorization', userToken).send({
    template_id: templateId,
    title: 'Thiệp Thumb Test',
    slug: 'thiep-thumb-test',
    status: 'draft',
  });
  assert.equal(createRes.status, 201);
  const inv = createRes.body.data?.invitation || createRes.body.data || createRes.body.invitation;
  assert.equal(inv.thumbnail_url, 'https://cdn.example.com/template-thumb.jpg');

  const CUSTOM = 'https://cdn.example.com/custom-cover.jpg';
  // Publish như FE Ultimate: PUT /invitations với thumbnail_url + status published
  const pubRes = await request(app).put('/api/v1/wedding/invitations').set('Authorization', userToken).send({
    uuid: inv.uuid,
    title: 'Thiệp Thumb Test',
    slug: 'thiep-thumb-test',
    template_id: templateId,
    thumbnail_url: CUSTOM,
    html_content: '<html><head><title>Thiệp Thumb Test</title></head><body>hi</body></html>',
    status: 'published',
    visibility: 'public',
  });
  assert.equal(pubRes.status, 200);
  const published = pubRes.body.data?.invitation || pubRes.body.data;
  assert.equal(published.thumbnail_url, CUSTOM);

  // Đọc lại qua API public (như InvitationViewPage/worker dùng)
  const pub = await request(app).get('/api/v1/wedding/invitation?slug=thiep-thumb-test');
  assert.equal(pub.status, 200);
  const pubInv = pub.body.data?.invitation || (Array.isArray(pub.body.data) ? pub.body.data[0] : pub.body.data) || pub.body.invitation;
  assert.equal(pubInv.thumbnail_url, CUSTOM);

  // OG endpoint cho worker
  const og = await request(app).get('/api/v1/wedding/invitation-og?slug=thiep-thumb-test');
  assert.equal(og.status, 200);
  const ogInv = og.body.data?.invitation || (Array.isArray(og.body.data) ? og.body.data[0] : og.body.data) || og.body.og || og.body.data;
  assert.equal(ogInv.thumbnail_url, CUSTOM);

  // Publish lại không gửi thumbnail -> giữ nguyên cũ
  const repub = await request(app).put('/api/v1/wedding/invitations').set('Authorization', userToken).send({
    uuid: inv.uuid, title: 'Thiệp Thumb Test 2', status: 'published',
  });
  assert.equal(repub.status, 200);
  const republished = repub.body.data?.invitation || repub.body.data;
  assert.equal(republished.thumbnail_url, CUSTOM);

  // Đổi thumbnail + publish lại -> cập nhật
  const CUSTOM2 = 'https://cdn.example.com/custom-cover-2.jpg';
  const repub2 = await request(app).put('/api/v1/wedding/invitations').set('Authorization', userToken).send({
    uuid: inv.uuid, thumbnail_url: CUSTOM2, status: 'published',
  });
  assert.equal(repub2.status, 200);
  assert.equal((repub2.body.data?.invitation || repub2.body.data).thumbnail_url, CUSTOM2);
});

