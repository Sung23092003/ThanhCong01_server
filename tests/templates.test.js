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

before(async () => {
  await sequelize.sync({ force: true });
  await seedDatabase();

  // Fixture tự tạo thay cho mẫu thiệp seed mặc định (đã xóa vĩnh viễn khỏi hệ thống)
  const category = await Category.findOne({ where: { slug: 'thiep-cuoi' } });
  await Template.bulkCreate(
    [1, 2, 3, 4].map((index) => ({
      name: `Mẫu thiệp thử nghiệm ${index}`,
      slug: `mau-thiep-thu-nghiem-${index}`,
      category_id: category?.id ?? null,
      description: 'Template fixture dùng cho test',
      template_type: 'html',
      html_template: '<html><body>Fixture</body></html>',
      design_data: JSON.stringify({
        width: 800,
        elements: [{ id: `fixture-${index}`, type: 'text', text: 'Xin chào' }],
      }),
      tags: JSON.stringify(['test']),
      is_active: true,
      is_editable: true,
      status: 'active',
    })),
  );
});

after(async () => {
  await sequelize.close();
});

test('public categories support range pagination', async () => {
  const response = await request(app).get('/api/v1/wedding/categories?from=1&to=20');

  assert.equal(response.status, 200);
  assert.equal(response.body.status, true);
  assert.ok(Array.isArray(response.body.data));
  assert.ok(response.body.data.length >= 4);
  assert.ok(response.body.pagination.total >= 4);
  assert.equal(response.body.pagination.from, 1);

  const first = response.body.data[0];
  assert.ok(first.id);
  assert.ok(first.slug);
  assert.equal(first.deleted_at, null);
});

test('public templates expose sample template data', async () => {
  const list = await request(app).get('/api/v1/wedding/templates?is_active=1&limit=10');

  assert.equal(list.status, 200);
  assert.equal(list.body.status, true);
  assert.ok(Array.isArray(list.body.data));
  assert.ok(list.body.data.length >= 4);

  const template = list.body.data[0];
  assert.ok(template.id);
  assert.ok(template.name);
  assert.ok(template.slug);
  assert.equal(template.deleted_at, null);
  assert.equal(template.design_data, undefined);

  const detail = await request(app).get(
    `/api/v1/wedding/templates?slug=${encodeURIComponent(template.slug)}&limit=10`,
  );

  assert.equal(detail.status, 200);
  assert.ok(Array.isArray(detail.body.data));
  assert.equal(detail.body.data[0].slug, template.slug);
  assert.ok(detail.body.data[0].design_data);
  assert.ok(Array.isArray(detail.body.data[0].design_data.elements));
});

test('admin can create, update and delete a category', async () => {
  const token = await loginAdmin();

  const created = await request(app)
    .post('/api/v1/wedding/categories')
    .set('Authorization', token)
    .send({
      name: 'Danh mục thử nghiệm',
      slug: 'danh-muc-thu-nghiem',
      description: 'Mô tả',
      display_order: 99,
      is_active: 1,
    });

  assert.equal(created.status, 201);
  assert.equal(created.body.data.slug, 'danh-muc-thu-nghiem');

  const categoryId = created.body.data.id;

  const updated = await request(app)
    .put('/api/v1/wedding/categories')
    .set('Authorization', token)
    .send({ id: categoryId, name: 'Danh mục đã sửa', is_active: 0 });

  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.name, 'Danh mục đã sửa');
  assert.equal(updated.body.data.is_active, false);

  const deleted = await request(app)
    .delete('/api/v1/wedding/categories')
    .set('Authorization', token)
    .send({ id: categoryId });

  assert.equal(deleted.status, 200);

  const list = await request(app).get(
    '/api/v1/wedding/categories?keyword=Danh%20m%E1%BB%A5c%20%C4%91%C3%A3%20s%E1%BB%ADa',
  );
  assert.equal(list.status, 200);
  assert.equal(list.body.data.length, 0);
});

test('admin can create, update and delete a template', async () => {
  const token = await loginAdmin();
  const categories = await request(app).get('/api/v1/wedding/categories?limit=1');
  const categoryId = categories.body.data[0].id;

  const created = await request(app)
    .post('/api/v1/wedding/templates')
    .set('Authorization', token)
    .send({
      name: 'Template thử nghiệm',
      slug: 'template-thu-nghiem',
      category_id: categoryId,
      description: 'Template dùng cho test',
      thumbnail_url: 'https://example.com/thumb.jpg',
      template_type: 'html',
      html_template: '<html><body>Hello</body></html>',
      design_data: { width: 800, elements: [{ id: 'canvas-1', type: 'text' }] },
      tags: JSON.stringify(['test', 'wedding']),
      is_active: 1,
      is_premium: 0,
      is_editable: 1,
      status: 'published',
    });

  assert.equal(created.status, 201);
  assert.equal(created.body.data.slug, 'template-thu-nghiem');
  assert.equal(created.body.data.status, 'active');
  assert.ok(created.body.data.tags.includes('test'));
  assert.equal(created.body.data.design_data.elements[0].id, 'canvas-1');

  const templateId = created.body.data.id;

  const detail = await request(app).get(
    '/api/v1/wedding/templates?slug=template-thu-nghiem&limit=10',
  );
  assert.equal(detail.status, 200);
  assert.equal(detail.body.data[0].html_template, '<html><body>Hello</body></html>');
  assert.equal(detail.body.data[0].design_data.width, 800);

  const updated = await request(app)
    .put('/api/v1/wedding/templates')
    .set('Authorization', token)
    .send({
      id: templateId,
      name: 'Template đã sửa',
      html_template: '<html><body>Updated</body></html>',
      design_data: { width: 900, elements: [{ id: 'canvas-2', type: 'image' }] },
      is_active: 0,
    });

  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.name, 'Template đã sửa');
  assert.equal(updated.body.data.is_active, false);
  assert.equal(updated.body.data.html_template, '<html><body>Updated</body></html>');
  assert.equal(updated.body.data.design_data.elements[0].id, 'canvas-2');

  const deleted = await request(app)
    .delete('/api/v1/wedding/templates')
    .set('Authorization', token)
    .send({ id: templateId });

  assert.equal(deleted.status, 200);

  const list = await request(app).get('/api/v1/wedding/templates?keyword=Template%20%C4%91%C3%A3%20s%E1%BB%ADa');
  assert.equal(list.status, 200);
  assert.equal(list.body.data.length, 0);
});

test('favorite templates can be toggled and filtered', async () => {
  const token = await loginAdmin();
  const list = await request(app).get('/api/v1/wedding/templates?is_active=1&limit=1');
  const template = list.body.data[0];

  const toggled = await request(app)
    .post('/api/v1/wedding/toggleFavorite')
    .set('Authorization', token)
    .send({ template_id: template.id });

  assert.equal(toggled.status, 200);
  assert.equal(toggled.body.data.is_favorite, true);

  const favorites = await request(app)
    .get('/api/v1/wedding/templates?is_favorite=1&limit=20')
    .set('Authorization', token);

  assert.equal(favorites.status, 200);
  assert.ok(favorites.body.data.some((item) => item.id === template.id));
  assert.ok(favorites.body.data.every((item) => item.is_favorite === true));

  const untoggled = await request(app)
    .post('/api/v1/wedding/toggleFavorite')
    .set('Authorization', token)
    .send({ template_id: template.id });

  assert.equal(untoggled.status, 200);
  assert.equal(untoggled.body.data.is_favorite, false);
});
