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

const { default: sequelize } = await import('../src/config/database.js');
const models = await import('../src/models/index.js');
await import('../src/models/index.js');
const { seedDatabase } = await import('../src/seeders/seed.js');
const { default: app } = await import('../src/app.js');
const { default: request } = await import('supertest');

const Template =
  models.Template || (await import('../src/models/template.model.js')).default;
const Invitation =
  models.Invitation ||
  (await import('../src/models/invitation.model.js')).default;
const Category =
  models.Category || (await import('../src/models/category.model.js')).default;
const User = models.User || (await import('../src/models/user.model.js')).default;

const PURCHASE_MSG = 'you.need.to.purchase.the.template.before.publishing.';
const uniqueSlug = (prefix) =>
  `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

let adminToken;
let adminUuid;
let userToken;
let userUuid;
let premiumTemplate;
let ownedPremiumTemplate;
let freeTemplate;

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
    .send({ email, password: 'User@123456', first_name: 'Gate', last_name: 'User' });
  assert.equal(response.status, 200, JSON.stringify(response.body));
  return { token: response.body.Authorization, uuid: response.body.data.uuid };
};

const createPremiumTemplate = async (overrides = {}) => {
  const category = await Category.findOne({ where: { slug: 'thiep-cuoi' } });
  return Template.create({
    name: 'Mẫu thu phí test',
    slug: uniqueSlug('mau-thu-phi-test'),
    category_id: category?.id ?? null,
    description: 'Template thu phí dùng cho test',
    template_type: 'html',
    html_template: '<html><body>Premium fixture</body></html>',
    price: 10000,
    is_premium: true,
    is_active: true,
    status: 'active',
    ...overrides,
  });
};

const createInvitation = async (token, templateId, status = 'draft') => {
  const slug = uniqueSlug('thiep-gate-test');
  const response = await request(app)
    .post('/api/v1/wedding/invitations')
    .set('Authorization', token)
    .send({ template_id: templateId, title: 'Thiệp gate test', slug, status });
  return response;
};

const publishInvitation = async (token, uuid) =>
  request(app)
    .put('/api/v1/wedding/invitations')
    .set('Authorization', token)
    .send({ uuid, status: 'published' });

before(async () => {
  await sequelize.sync({ force: true });
  await seedDatabase();

  adminToken = await loginAdmin();
  const admin = await User.findOne({ where: { email: 'admin@test.local' } });
  adminUuid = admin.uuid;

  const registered = await registerUser('gate-user@test.local');
  userToken = registered.token;
  userUuid = registered.uuid;

  premiumTemplate = await createPremiumTemplate();
  ownedPremiumTemplate = await createPremiumTemplate({
    name: 'Mẫu thu phí của user',
    created_by_uuid: userUuid,
  });
  freeTemplate = await createPremiumTemplate({
    name: 'Mẫu miễn phí test',
    is_premium: false,
    price: 0,
  });
});

after(async () => {
  await sequelize.close();
});

test('publish mẫu thu phí chưa trả tiền bị chặn 402 kèm slug; draft vẫn tạo được', async () => {
  const created = await createInvitation(userToken, premiumTemplate.id, 'draft');
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const invitationUuid = created.body.data.uuid;

  const publish = await publishInvitation(userToken, invitationUuid);
  assert.equal(publish.status, 402, JSON.stringify(publish.body));
  assert.equal(publish.body.msg, PURCHASE_MSG);
  assert.equal(publish.body.slug, premiumTemplate.slug);

  const row = await Invitation.findOne({ where: { uuid: invitationUuid } });
  assert.equal(row.status, 'draft');
});

test('tạo thiệp trực tiếp ở trạng thái published với mẫu thu phí cũng bị chặn', async () => {
  const created = await createInvitation(userToken, premiumTemplate.id, 'published');
  assert.equal(created.status, 402, JSON.stringify(created.body));
  assert.equal(created.body.msg, PURCHASE_MSG);
  assert.equal(created.body.slug, premiumTemplate.slug);
});

test('admin được publish mẫu thu phí (miễn trừ)', async () => {
  const created = await createInvitation(userToken, premiumTemplate.id, 'draft');
  assert.equal(created.status, 201);
  const publish = await publishInvitation(adminToken, created.body.data.uuid);
  assert.equal(publish.status, 200, JSON.stringify(publish.body));
  assert.equal(publish.body.data.status, 'published');
});

test('sau khi trả tiền đơn mẫu (bank + admin confirm), publish thành công', async () => {
  const created = await createInvitation(userToken, premiumTemplate.id, 'draft');
  assert.equal(created.status, 201);
  const invitationUuid = created.body.data.uuid;

  const blocked = await publishInvitation(userToken, invitationUuid);
  assert.equal(blocked.status, 402);

  // Đơn mua mẫu theo đúng payload frontend gửi lúc bị chặn publish.
  const orderRes = await request(app)
    .post('/api/v1/user/createOrder')
    .set('Authorization', userToken)
    .send({
      amount: premiumTemplate.price,
      type: 'purchase',
      item: 'template_purchase',
      item_id: premiumTemplate.id,
    });
  assert.equal(orderRes.status, 201, JSON.stringify(orderRes.body));
  assert.equal(orderRes.body.order.template_id, premiumTemplate.id);
  assert.equal(Number(orderRes.body.order.total_amount), 10000);

  const bankPay = await request(app)
    .post('/api/v1/user/payWithBank')
    .set('Authorization', userToken)
    .send({ order_code: orderRes.body.order.order_code });
  assert.equal(bankPay.status, 200, JSON.stringify(bankPay.body));

  const confirmed = await request(app)
    .post('/api/v1/user/confirmPayment')
    .set('Authorization', adminToken)
    .send({ payment_code: bankPay.body.payment.payment_code });
  assert.equal(confirmed.status, 200, JSON.stringify(confirmed.body));

  const publish = await publishInvitation(userToken, invitationUuid);
  assert.equal(publish.status, 200, JSON.stringify(publish.body));
  assert.equal(publish.body.data.status, 'published');
});

test('chủ sở hữu mẫu thu phí được publish không cần trả tiền', async () => {
  const created = await createInvitation(userToken, ownedPremiumTemplate.id, 'draft');
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const publish = await publishInvitation(userToken, created.body.data.uuid);
  assert.equal(publish.status, 200, JSON.stringify(publish.body));
});

test('mẫu miễn phí publish bình thường', async () => {
  const created = await createInvitation(userToken, freeTemplate.id, 'draft');
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const publish = await publishInvitation(userToken, created.body.data.uuid);
  assert.equal(publish.status, 200, JSON.stringify(publish.body));
});

test('list/detail trả is_purchased + has_access theo người dùng hiện tại', async () => {
  // userToken đã trả tiền premiumTemplate ở test trước đó.
  const paidList = await request(app)
    .get(`/api/v1/wedding/templates?slug=${premiumTemplate.slug}`)
    .set('Authorization', userToken);
  assert.equal(paidList.status, 200, JSON.stringify(paidList.body));
  assert.equal(paidList.body.data[0].is_purchased, true);
  assert.equal(paidList.body.data[0].has_access, true);

  const paidDetail = await request(app)
    .get(`/api/v1/wedding/templates/${premiumTemplate.id}`)
    .set('Authorization', userToken);
  assert.equal(paidDetail.status, 200, JSON.stringify(paidDetail.body));
  assert.equal(paidDetail.body.data.is_purchased, true);
  assert.equal(paidDetail.body.data.has_access, true);

  // Ẩn danh: chưa mua.
  const anonList = await request(app).get(
    `/api/v1/wedding/templates?slug=${premiumTemplate.slug}`,
  );
  assert.equal(anonList.body.data[0].is_purchased, false);
  assert.equal(anonList.body.data[0].has_access, false);

  // User khác chưa mua.
  const other = await registerUser('gate-unpaid@test.local');
  const unpaidList = await request(app)
    .get(`/api/v1/wedding/templates?slug=${premiumTemplate.slug}`)
    .set('Authorization', other.token);
  assert.equal(unpaidList.body.data[0].is_purchased, false);
  assert.equal(unpaidList.body.data[0].has_access, false);

  // Chủ mẫu: has_access true dù is_purchased false.
  const ownedList = await request(app)
    .get(`/api/v1/wedding/templates?slug=${ownedPremiumTemplate.slug}`)
    .set('Authorization', userToken);
  assert.equal(ownedList.body.data[0].is_owner, true);
  assert.equal(ownedList.body.data[0].has_access, true);
});
