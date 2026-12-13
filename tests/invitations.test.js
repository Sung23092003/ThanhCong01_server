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

const uniqueSlug = (prefix) => `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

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

test('invitation lifecycle: create from template, edit, publish, public view, lock, versions, restore, delete', async () => {
  const token = await loginAdmin();

  const templateList = await request(app)
    .get('/api/v1/wedding/templates?limit=10')
    .set('Authorization', token);
  assert.equal(templateList.status, 200);
  assert.ok(templateList.body.data.length > 0);
  const template = templateList.body.data[0];

  const slug = uniqueSlug('thiep-moi-test');
  const created = await request(app)
    .post('/api/v1/wedding/invitations')
    .set('Authorization', token)
    .send({
      template_id: template.id,
      title: 'Thiệp mời thử nghiệm',
      slug,
      wishes_password: '123456',
      rsvp_password: '654321',
    });

  assert.equal(created.status, 201);
  const createdInvitation = created.body.data;
  assert.equal(createdInvitation.slug, slug);
  assert.equal(createdInvitation.status, 'draft');
  assert.equal(createdInvitation.template_id, template.id);
  assert.ok(createdInvitation.uuid);
  assert.ok(createdInvitation.user_uuid);
  assert.ok(createdInvitation.design_data);
  assert.ok(Array.isArray(createdInvitation.design_data.elements));
  assert.equal(createdInvitation.wishes_password, '123456');
  assert.equal(createdInvitation.rsvp_password, '654321');

  const ownerDetail = await request(app)
    .get(`/api/v1/wedding/invitations?uuid=${createdInvitation.uuid}`)
    .set('Authorization', token);

  assert.equal(ownerDetail.status, 200);
  assert.equal(ownerDetail.body.data.length, 1);
  assert.equal(ownerDetail.body.data[0].uuid, createdInvitation.uuid);
  assert.equal(ownerDetail.body.data[0].wishes_password, '123456');
  assert.ok('html_content' in ownerDetail.body.data[0]);

  const updatedHtml = '<!doctype html><html><body><h1>Thiệp mời đã sửa</h1></body></html>';
  const updatedDesignData = JSON.stringify({
    canvas: { width: 450, height: 2520, background: '#fff' },
    elements: [],
  });
  const updatedImageData = JSON.stringify([{ url: 'https://example.com/image.jpg' }]);

  const updated = await request(app)
    .put('/api/v1/wedding/invitations')
    .set('Authorization', token)
    .send({
      uuid: createdInvitation.uuid,
      title: 'Thiệp mời đã sửa',
      html_content: updatedHtml,
      design_data: updatedDesignData,
      image_data: updatedImageData,
      status: 'published',
    });

  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.title, 'Thiệp mời đã sửa');
  assert.equal(updated.body.data.status, 'published');
  assert.equal(updated.body.data.html_content, updatedHtml);
  assert.ok(updated.body.data.design_data);
  assert.equal(updated.body.data.design_data.canvas.width, 450);
  assert.equal(updated.body.data.image_data, updatedImageData);

  const preview = await request(app)
    .get(`/api/v1/wedding/invitations?slug=${encodeURIComponent(slug)}`);
  assert.equal(preview.status, 200);
  assert.equal(preview.body.data.length, 1);
  assert.equal(preview.body.data[0].html_content, updatedHtml);
  assert.equal(preview.body.data[0].wishes_locked, true);
  assert.equal(preview.body.data[0].wishes_password, undefined);

  const publicView = await request(app)
    .get(`/api/v1/wedding/invitation?slug=${encodeURIComponent(slug)}`);
  assert.equal(publicView.status, 200);
  assert.equal(publicView.body.status, true);
  assert.equal(publicView.body.data.invitation.uuid, createdInvitation.uuid);
  assert.equal(publicView.body.invitation.uuid, createdInvitation.uuid);
  assert.ok(Array.isArray(publicView.body.data.wishes));
  assert.ok(publicView.body.data.stats);
  assert.equal(publicView.body.data.wishes_locked, true);
  assert.equal(publicView.body.data.rsvps_locked, true);
  assert.equal(publicView.body.data.invitation.wishes_password, undefined);

  const unlockedPublicView = await request(app)
    .get(
      `/api/v1/wedding/invitation?slug=${encodeURIComponent(slug)}&passwordWishes=123456&passwordRsvp=654321`,
    );
  assert.equal(unlockedPublicView.status, 200);
  assert.equal(unlockedPublicView.body.data.wishes_locked, false);
  assert.equal(unlockedPublicView.body.data.rsvps_locked, false);

  const lockCheck = await request(app)
    .post('/api/v1/wedding/invitation_lock_check')
    .set('Authorization', token)
    .send({ uuid: createdInvitation.uuid });
  assert.equal(lockCheck.status, 200);
  assert.equal(lockCheck.body.locked, false);

  const acquired = await request(app)
    .post('/api/v1/wedding/invitation_lock')
    .set('Authorization', token)
    .send({ uuid: createdInvitation.uuid, editor_id: 'test-editor' });
  assert.equal(acquired.status, 200);
  assert.equal(acquired.body.locked, true);
  assert.equal(acquired.body.self, true);

  const lockCheckAgain = await request(app)
    .post('/api/v1/wedding/invitation_lock_check')
    .set('Authorization', token)
    .send({ uuid: createdInvitation.uuid });
  assert.equal(lockCheckAgain.body.locked, true);
  assert.equal(lockCheckAgain.body.self, true);

  const unlocked = await request(app)
    .delete('/api/v1/wedding/invitation_unlock')
    .set('Authorization', token)
    .send({ uuid: createdInvitation.uuid, editor_id: 'test-editor' });
  assert.equal(unlocked.status, 200);
  assert.equal(unlocked.body.released, true);

  const versions = await request(app)
    .get(`/api/v1/wedding/invitations/${createdInvitation.uuid}/versions`)
    .set('Authorization', token);
  assert.equal(versions.status, 200);
  assert.ok(Array.isArray(versions.body.data));
  assert.ok(versions.body.data.length >= 2);
  const firstVersion = versions.body.data[versions.body.data.length - 1];
  assert.equal(firstVersion.version_number, 1);

  const restored = await request(app)
    .post(`/api/v1/wedding/invitations/${createdInvitation.uuid}/restore`)
    .set('Authorization', token)
    .send({ version_number: 1 });
  assert.equal(restored.status, 200);
  assert.equal(restored.body.data.title, 'Thiệp mời thử nghiệm');
  assert.equal(restored.body.data.status, 'draft');

  const deleted = await request(app)
    .delete('/api/v1/wedding/invitations')
    .set('Authorization', token)
    .send({ uuid: createdInvitation.uuid });
  assert.equal(deleted.status, 200);
  assert.equal(deleted.body.deleted, 1);

  const afterDelete = await request(app)
    .get(`/api/v1/wedding/invitations?uuid=${createdInvitation.uuid}`)
    .set('Authorization', token);
  assert.equal(afterDelete.status, 200);
  assert.equal(afterDelete.body.data.length, 0);
});

test('invitation-og: lightweight public OG payload, drafts hidden from anonymous', async () => {
  const token = await loginAdmin();

  const templateList = await request(app)
    .get('/api/v1/wedding/templates?limit=10')
    .set('Authorization', token);
  const template = templateList.body.data[0];

  const slug = uniqueSlug('thiep-og-test');
  const created = await request(app)
    .post('/api/v1/wedding/invitations')
    .set('Authorization', token)
    .send({
      template_id: template.id,
      title: 'Thiệp OG thử nghiệm',
      slug,
      status: 'published',
      description: 'Mô tả thiệp OG',
      thumbnail_url: 'https://api.nhathieponline.com/uploads/wedding/og-cover.png',
    });
  assert.equal(created.status, 201);

  // Anonymous: published invitation resolves with OG fields only.
  const og = await request(app).get(`/api/v1/wedding/invitation-og?slug=${encodeURIComponent(slug)}`);
  assert.equal(og.status, 200);
  assert.equal(og.body.status, true);
  assert.equal(og.body.data.slug, slug);
  assert.equal(og.body.data.title, 'Thiệp OG thử nghiệm');
  assert.equal(og.body.data.description, 'Mô tả thiệp OG');
  assert.equal(og.body.data.thumbnail_url, 'https://api.nhathieponline.com/uploads/wedding/og-cover.png');
  assert.equal(og.body.data.html_content, undefined);
  assert.equal(og.body.data.wishes, undefined);

  // Anonymous: draft invitation must not leak OG data.
  const draftSlug = uniqueSlug('thiep-og-draft');
  const draft = await request(app)
    .post('/api/v1/wedding/invitations')
    .set('Authorization', token)
    .send({ template_id: template.id, title: 'Thiệp nháp OG', slug: draftSlug, status: 'draft' });
  assert.equal(draft.status, 201);

  const draftOg = await request(app).get(`/api/v1/wedding/invitation-og?slug=${encodeURIComponent(draftSlug)}`);
  assert.equal(draftOg.status, 404);

  const missingOg = await request(app).get('/api/v1/wedding/invitation-og?slug=khong-ton-tai-og-12345');
  assert.equal(missingOg.status, 404);
});
