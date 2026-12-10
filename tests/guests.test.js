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

test('guest management lifecycle, import/export and bulk deletion', async () => {
  const token = await loginAdmin();

  const templateList = await request(app)
    .get('/api/v1/wedding/templates?limit=10')
    .set('Authorization', token);
  assert.equal(templateList.status, 200);
  assert.ok(templateList.body.data.length > 0);
  const template = templateList.body.data[0];

  const slug = uniqueSlug('guests-test');
  const createdInvitation = await request(app)
    .post('/api/v1/wedding/invitations')
    .set('Authorization', token)
    .send({
      template_id: template.id,
      title: 'Thiệp quản lý khách mời',
      slug,
    });
  assert.equal(createdInvitation.status, 201);
  const invitation = createdInvitation.body.data;

  const createdGuest = await request(app)
    .post(`/api/v1/wedding/invitations/${invitation.uuid}/guests`)
    .set('Authorization', token)
    .send({
      name: 'Nguyễn Văn A',
      phone: '0901234567',
      email: 'vana@example.com',
      group_name: 'Nhà trai',
      side: 'groom',
      number_of_guests: 3,
      status: 'confirmed',
      event_types: ['cuoi_nha_trai'],
      is_vip: true,
    });

  assert.equal(createdGuest.status, 201);
  assert.equal(createdGuest.body.status, true);
  assert.equal(createdGuest.body.data.guest_name, 'Nguyễn Văn A');
  assert.equal(createdGuest.body.data.name, 'Nguyễn Văn A');
  assert.equal(createdGuest.body.data.number_of_guests, 3);
  assert.equal(createdGuest.body.data.status, 'attending');
  assert.equal(createdGuest.body.data.attendance, 'attending');
  assert.deepEqual(createdGuest.body.data.event_types, ['cuoi_nha_trai']);
  assert.equal(createdGuest.body.data.is_vip, true);
  assert.ok(createdGuest.body.data.uuid);
  const guestUuid = createdGuest.body.data.uuid;

  const missingName = await request(app)
    .post(`/api/v1/wedding/invitations/${invitation.uuid}/guests`)
    .set('Authorization', token)
    .send({ phone: '0900000000' });
  assert.equal(missingName.status, 422);

  const list = await request(app)
    .get(`/api/v1/wedding/invitations/${invitation.uuid}/guests?status=attending&keyword=Nguyễn&from=1&to=10`)
    .set('Authorization', token);
  assert.equal(list.status, 200);
  assert.equal(list.body.status, true);
  assert.equal(list.body.data.length, 1);
  assert.equal(list.body.data[0].uuid, guestUuid);
  assert.equal(list.body.stats.total, 1);
  assert.equal(list.body.stats.attending, 1);
  assert.equal(list.body.stats.total_guests, 3);
  assert.equal(list.body.stats.attending_guests, 3);
  assert.equal(list.body.stats.filtered_total, 1);
  assert.equal(list.body.pagination.total, 1);

  const detail = await request(app)
    .get(`/api/v1/wedding/guests/${guestUuid}`)
    .set('Authorization', token);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.data.guest_name, 'Nguyễn Văn A');
  assert.equal(detail.body.invitation.uuid, invitation.uuid);

  const updated = await request(app)
    .put(`/api/v1/wedding/guests/${guestUuid}`)
    .set('Authorization', token)
    .send({
      attendance: 'declined',
      table: 'B1',
      note: 'Bận việc gia đình',
    });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.status, 'declined');
  assert.equal(updated.body.data.table_number, 'B1');
  assert.equal(updated.body.data.note, 'Bận việc gia đình');

  const flatCreate = await request(app)
    .post('/api/v1/wedding/guests')
    .set('Authorization', token)
    .send({
      invitation_uuid: invitation.uuid,
      guest_name: 'Trần Thị B',
      phone: '0987654321',
      group_name: 'Nhà gái',
      guests: 2,
    });
  assert.equal(flatCreate.status, 201);
  assert.equal(flatCreate.body.data.status, 'invited');
  const secondGuestUuid = flatCreate.body.data.uuid;

  const imported = await request(app)
    .post('/api/v1/wedding/guests/import')
    .set('Authorization', token)
    .send({
      invitation_uuid: invitation.uuid,
      guests: [
        { name: 'Lê Văn C', phone: '0911111111', group: 'Bạn bè', guests: 1 },
        { name: 'Phạm Thị D', phone: '0922222222', group: 'Bạn bè', guests: 2 },
        { phone: '0933333333' },
      ],
    });
  assert.equal(imported.status, 200);
  assert.equal(imported.body.imported, 2);
  assert.equal(imported.body.skipped, 1);
  assert.equal(imported.body.total, 3);
  assert.equal(imported.body.errors.length, 1);

  const exported = await request(app)
    .get(`/api/v1/wedding/guests/export?invitation_uuid=${invitation.uuid}`)
    .set('Authorization', token);
  assert.equal(exported.status, 200);
  assert.equal(exported.body.total, 4);
  assert.equal(exported.body.stats.total, 4);
  assert.equal(exported.body.stats.total_guests, 8);

  const bulkDeleted = await request(app)
    .delete('/api/v1/wedding/guests')
    .set('Authorization', token)
    .send({ uuids: [guestUuid, secondGuestUuid] });
  assert.equal(bulkDeleted.status, 200);
  assert.equal(bulkDeleted.body.deleted, 2);

  const remaining = await request(app)
    .get(`/api/v1/wedding/invitations/${invitation.uuid}/guests`)
    .set('Authorization', token);
  assert.equal(remaining.status, 200);
  assert.equal(remaining.body.data.length, 2);

  const remainingUuid = remaining.body.data[0].uuid;
  const deleted = await request(app)
    .delete(`/api/v1/wedding/guests/${remainingUuid}`)
    .set('Authorization', token);
  assert.equal(deleted.status, 200);
  assert.equal(deleted.body.deleted, 1);

  const unauthorised = await request(app)
    .get(`/api/v1/wedding/invitations/${invitation.uuid}/guests`);
  assert.equal(unauthorised.status, 401);
});
