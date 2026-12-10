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

test('public wishes/rsvp submission, grouped admin lists, locks and deletion', async () => {
  const token = await loginAdmin();

  const templateList = await request(app)
    .get('/api/v1/wedding/templates?limit=10')
    .set('Authorization', token);
  assert.equal(templateList.status, 200);
  assert.ok(templateList.body.data.length > 0);
  const template = templateList.body.data[0];

  const slug = uniqueSlug('rsvp-wishes-test');
  const created = await request(app)
    .post('/api/v1/wedding/invitations')
    .set('Authorization', token)
    .send({
      template_id: template.id,
      title: 'Thiệp RSVP/Wishes test',
      slug,
    });

  assert.equal(created.status, 201);
  const invitation = created.body.data;
  assert.ok(invitation.uuid);

  const published = await request(app)
    .put('/api/v1/wedding/invitations')
    .set('Authorization', token)
    .send({
      uuid: invitation.uuid,
      status: 'published',
      html_content: '<!doctype html><html><body><h1>RSVP/Wishes</h1></body></html>',
    });
  assert.equal(published.status, 200);

  const wishResponse = await request(app)
    .post('/api/v1/wedding/wishes')
    .send({
      invitation_uuid: invitation.uuid,
      guest_name: 'Nguyễn Văn Khách',
      phone: '0901234567',
      email: 'khach@example.com',
      message: 'Chúc mừng hạnh phúc!',
    });

  assert.equal(wishResponse.status, 201);
  assert.equal(wishResponse.body.status, true);
  assert.equal(wishResponse.body.data.guest_name, 'Nguyễn Văn Khách');
  assert.equal(wishResponse.body.data.message, 'Chúc mừng hạnh phúc!');
  assert.ok(wishResponse.body.data.uuid);
  const wishUuid = wishResponse.body.data.uuid;

  const rsvpResponse = await request(app)
    .post('/api/v1/wedding/rsvp')
    .send({
      invitation_uuid: invitation.uuid,
      guest_name: 'Trần Thị Khách',
      phone: '0987654321',
      number_of_guests: 3,
      status: 'attending',
      event_types: ['cuoi_nha_trai', 'cuoi_nha_gai'],
      message: 'Sẽ tham dự đầy đủ',
    });

  assert.equal(rsvpResponse.status, 201);
  assert.equal(rsvpResponse.body.status, true);
  assert.equal(rsvpResponse.body.data.number_of_guests, 3);
  assert.equal(rsvpResponse.body.data.status, 'attending');
  assert.deepEqual(rsvpResponse.body.data.event_types, ['cuoi_nha_trai', 'cuoi_nha_gai']);
  assert.deepEqual(rsvpResponse.body.data.events, ['cuoi_nha_trai', 'cuoi_nha_gai']);
  const rsvpUuid = rsvpResponse.body.data.uuid;

  const publicView = await request(app)
    .get(`/api/v1/wedding/invitation?slug=${encodeURIComponent(slug)}`);
  assert.equal(publicView.status, 200);
  assert.equal(publicView.body.data.wishes.length, 1);
  assert.equal(publicView.body.data.rsvps.length, 1);
  assert.equal(publicView.body.data.wishes[0].uuid, wishUuid);
  assert.equal(publicView.body.data.rsvps[0].uuid, rsvpUuid);
  assert.equal(publicView.body.data.stats.total_wishes, 1);
  assert.equal(publicView.body.data.stats.total_rsvps, 1);
  assert.equal(publicView.body.data.stats.total_guests, 3);

  const wishesAdmin = await request(app)
    .get('/api/v1/wedding/wishesAdmin?from=1&to=10')
    .set('Authorization', token);
  assert.equal(wishesAdmin.status, 200);
  assert.ok(Array.isArray(wishesAdmin.body.data));
  assert.ok(wishesAdmin.body.data.length >= 1);
  const wishesGroup = wishesAdmin.body.data.find(
    (group) => group.invitation_uuid === invitation.uuid,
  );
  assert.ok(wishesGroup);
  assert.equal(wishesGroup.title, 'Thiệp RSVP/Wishes test');
  assert.equal(wishesGroup.slug, slug);
  assert.equal(wishesGroup.total_wishes, 1);
  assert.equal(wishesGroup.wishes.length, 1);
  assert.equal(wishesGroup.wishes[0].guest_name, 'Nguyễn Văn Khách');
  assert.equal(wishesAdmin.body.stats.total_wishes, 1);
  assert.ok(wishesAdmin.body.pagination.total >= 1);

  const rsvpAdmin = await request(app)
    .get('/api/v1/wedding/rsvpAdmin?from=1&to=10')
    .set('Authorization', token);
  assert.equal(rsvpAdmin.status, 200);
  assert.ok(Array.isArray(rsvpAdmin.body.data));
  const rsvpGroup = rsvpAdmin.body.data.find(
    (group) => group.invitation_uuid === invitation.uuid,
  );
  assert.ok(rsvpGroup);
  assert.equal(rsvpGroup.total_rsvps, 1);
  assert.equal(rsvpGroup.summary.attending, 1);
  assert.equal(rsvpGroup.summary.total_guests, 3);
  assert.equal(rsvpGroup.rsvps.length, 1);
  assert.equal(rsvpGroup.rsvps[0].status, 'attending');
  assert.equal(rsvpAdmin.body.stats.total_rsvp, 1);
  assert.equal(rsvpAdmin.body.stats.attending, 1);
  assert.equal(rsvpAdmin.body.stats.total_guests, 3);

  const protectedInvitation = await request(app)
    .put('/api/v1/wedding/invitations')
    .set('Authorization', token)
    .send({
      uuid: invitation.uuid,
      wishes_password: 'wish-pass',
      rsvp_password: 'rsvp-pass',
      status: 'published',
    });
  assert.equal(protectedInvitation.status, 200);

  const lockedView = await request(app)
    .get(`/api/v1/wedding/invitation?slug=${encodeURIComponent(slug)}`);
  assert.equal(lockedView.status, 200);
  assert.equal(lockedView.body.data.wishes_locked, true);
  assert.equal(lockedView.body.data.rsvps_locked, true);
  assert.equal(lockedView.body.data.wishes.length, 0);
  assert.equal(lockedView.body.data.rsvps.length, 0);
  assert.equal(lockedView.body.data.stats.total_wishes, 1);
  assert.equal(lockedView.body.data.stats.total_rsvps, 1);

  const unlockedView = await request(app)
    .get(
      `/api/v1/wedding/invitation?slug=${encodeURIComponent(slug)}&passwordWishes=wish-pass&passwordRsvp=rsvp-pass`,
    );
  assert.equal(unlockedView.status, 200);
  assert.equal(unlockedView.body.data.wishes_locked, false);
  assert.equal(unlockedView.body.data.rsvps_locked, false);
  assert.equal(unlockedView.body.data.wishes.length, 1);
  assert.equal(unlockedView.body.data.rsvps.length, 1);

  const deletedWishes = await request(app)
    .delete('/api/v1/wedding/wishesAdmin')
    .set('Authorization', token)
    .send({ uuids: [wishUuid] });
  assert.equal(deletedWishes.status, 200);
  assert.equal(deletedWishes.body.deleted, 1);

  const deletedRsvp = await request(app)
    .delete('/api/v1/wedding/rsvpAdmin')
    .set('Authorization', token)
    .send({ uuids: [rsvpUuid] });
  assert.equal(deletedRsvp.status, 200);
  assert.equal(deletedRsvp.body.deleted, 1);

  const finalView = await request(app)
    .get(
      `/api/v1/wedding/invitation?slug=${encodeURIComponent(slug)}&passwordWishes=wish-pass&passwordRsvp=rsvp-pass`,
    );
  assert.equal(finalView.status, 200);
  assert.equal(finalView.body.data.wishes.length, 0);
  assert.equal(finalView.body.data.rsvps.length, 0);
  assert.equal(finalView.body.data.stats.total_wishes, 0);
  assert.equal(finalView.body.data.stats.total_rsvps, 0);
});
