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
const { Template, Category } = await import('../src/models/index.js');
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

const pathFromUrl = (url) => new URL(url).pathname;

before(async () => {
  await sequelize.sync({ force: true });
  await seedDatabase();

  // Fixture thay cho mẫu thiệp seed mặc định (đã xóa vĩnh viễn khỏi hệ thống)
  const category = await Category.findOne({ where: { slug: 'thiep-cuoi' } });
  await Template.create({
    name: 'Mẫu thiệp thử nghiệm',
    slug: 'mau-thiep-thu-nghiem',
    category_id: category?.id ?? null,
    description: 'Template fixture dùng cho test',
    template_type: 'html',
    html_template: '<html><body>Fixture</body></html>',
    design_data: JSON.stringify({ width: 800, elements: [{ id: 'fixture-1', type: 'text', text: 'Xin chào' }] }),
    tags: JSON.stringify(['test']),
    is_active: true,
    is_editable: true,
    status: 'active',
  });
});

after(async () => {
  await sequelize.close();
});

test('home page system, agency pages and home templates work end-to-end', async () => {
  const token = await loginAdmin();

  const missingSystem = await request(app)
    .get('/api/v1/wedding/home_page_get?domain=thieponline.net');
  assert.equal(missingSystem.status, 200);
  assert.equal(missingSystem.body.data, null);

  const createdSystem = await request(app)
    .put('/api/v1/wedding/home_page')
    .set('Authorization', token)
    .send({
      domain: 'thieponline.net',
      html_content: '<!doctype html><html><body><h1>System home</h1></body></html>',
      title: 'Trang chủ hệ thống',
    });
  assert.equal(createdSystem.status, 200);
  assert.equal(createdSystem.body.data.domain, 'thieponline.net');
  assert.equal(createdSystem.body.data.is_system, true);
  assert.ok(createdSystem.body.data.id);
  assert.ok(createdSystem.body.data.html_url.startsWith('http'));

  const systemHomePageId = createdSystem.body.data.id;
  const systemHtmlUrl = createdSystem.body.data.html_url;

  const systemDetail = await request(app)
    .get('/api/v1/wedding/home_page_get?domain=thieponline.net');
  assert.equal(systemDetail.status, 200);
  assert.equal(systemDetail.body.data.id, systemHomePageId);
  assert.ok(systemDetail.body.data.html_content.includes('System home'));

  const systemHtml = await request(app).get(pathFromUrl(systemHtmlUrl));
  assert.equal(systemHtml.status, 200);
  assert.match(systemHtml.headers['content-type'], /text\/html/);
  assert.ok(systemHtml.text.includes('System home'));

  const register = await request(app)
    .post('/api/v1/user/register')
    .send({
      email: 'agency1@test.local',
      password: 'Agency@123456',
      first_name: 'Agency',
      last_name: 'One',
    });
  assert.equal(register.status, 200);
  const agencyUser = register.body.data;
  assert.ok(agencyUser.uuid);

  const createdAgency = await request(app)
    .post('/api/v1/wedding/home_page_add_admin')
    .set('Authorization', token)
    .send({
      uuid: agencyUser.uuid,
      domain: 'agency.test',
      html_content: '<!doctype html><html><body><h1>Agency home</h1></body></html>',
    });
  assert.equal(createdAgency.status, 201);
  assert.equal(createdAgency.body.data.domain, 'agency.test');
  assert.equal(createdAgency.body.data.user_uuid, agencyUser.uuid);
  assert.equal(createdAgency.body.data.is_system, false);
  assert.ok(createdAgency.body.data.html_url);

  const agencyHomePageId = createdAgency.body.data.id;
  const agencyHtmlUrl = createdAgency.body.data.html_url;

  const agencyDetail = await request(app)
    .get('/api/v1/wedding/home_page_get?domain=agency.test');
  assert.equal(agencyDetail.status, 200);
  assert.equal(agencyDetail.body.data.id, agencyHomePageId);
  assert.ok(agencyDetail.body.data.html_content.includes('Agency home'));

  const agencyHtml = await request(app).get(pathFromUrl(agencyHtmlUrl));
  assert.equal(agencyHtml.status, 200);
  assert.ok(agencyHtml.text.includes('Agency home'));

  const agencyList = await request(app)
    .get('/api/v1/wedding/home_page_list_admin?from=1&to=10')
    .set('Authorization', token);
  assert.equal(agencyList.status, 200);
  assert.equal(agencyList.body.data.length, 1);
  assert.equal(agencyList.body.data[0].id, agencyHomePageId);
  assert.equal(agencyList.body.data[0].email, 'agency1@test.local');
  assert.equal(agencyList.body.pagination.total, 1);

  const updatedAgency = await request(app)
    .put('/api/v1/wedding/home_page')
    .set('Authorization', token)
    .send({
      id: agencyHomePageId,
      uuid: agencyUser.uuid,
      domain: 'agency.test',
      html_content: '<!doctype html><html><body><h1>Agency updated</h1></body></html>',
    });
  assert.equal(updatedAgency.status, 200);
  assert.equal(updatedAgency.body.data.id, agencyHomePageId);

  const updatedAgencyHtml = await request(app).get(pathFromUrl(agencyHtmlUrl));
  assert.equal(updatedAgencyHtml.status, 200);
  assert.ok(updatedAgencyHtml.text.includes('Agency updated'));

  const templates = await request(app)
    .get('/api/v1/wedding/home_template_get?from=1&to=10')
    .set('Authorization', token);
  assert.equal(templates.status, 200);
  assert.ok(Array.isArray(templates.body.data));
  assert.ok(templates.body.data.length > 0);
  assert.ok(templates.body.data[0].html_url);

  const templateHtml = await request(app).get(pathFromUrl(templates.body.data[0].html_url));
  assert.equal(templateHtml.status, 200);
  assert.match(templateHtml.headers['content-type'], /text\/html/);
  assert.ok(templateHtml.text.length > 0);

  const unauthorized = await request(app)
    .post('/api/v1/wedding/home_page_add_admin')
    .send({
      uuid: agencyUser.uuid,
      domain: 'agency-unauthorized.test',
      html_content: '<h1>No</h1>',
    });
  assert.equal(unauthorized.status, 401);

  const secondRegister = await request(app)
    .post('/api/v1/user/register')
    .send({
      email: 'agency2@test.local',
      password: 'Agency@123456',
      first_name: 'Agency',
      last_name: 'Two',
    });
  assert.equal(secondRegister.status, 200);

  const duplicateDomain = await request(app)
    .post('/api/v1/wedding/home_page_add_admin')
    .set('Authorization', token)
    .send({
      uuid: secondRegister.body.data.uuid,
      domain: 'agency.test',
      html_content: '<h1>Duplicate</h1>',
    });
  assert.equal(duplicateDomain.status, 409);
});
