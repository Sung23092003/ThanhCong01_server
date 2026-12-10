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
process.env.PASSWORD_RESET_EXPOSE_TOKEN = 'true';

const { default: sequelize } = await import('../src/config/database.js');
await import('../src/models/index.js');
const { seedDatabase } = await import('../src/seeders/seed.js');
const { default: app } = await import('../src/app.js');
const { default: request } = await import('supertest');

const bearer = (token) => (String(token).startsWith('Bearer ') ? token : `Bearer ${token}`);

before(async () => {
  await sequelize.sync({ force: true });
  await seedDatabase();
});

after(async () => {
  await sequelize.close();
});

test('health check', async () => {
  const response = await request(app).get('/api/v1/health');
  assert.equal(response.status, 200);
  assert.equal(response.body.status, true);
});

test('admin can login and load profile', async () => {
  const login = await request(app)
    .post('/api/v1/user/login')
    .send({ user_name: 'admin', password: 'Admin@123456' });

  assert.equal(login.status, 200);
  assert.equal(login.body.status, true);
  assert.ok(login.body.Authorization);
  assert.equal(login.body.data.email, 'admin@test.local');
  assert.ok(login.body.roles.some((role) => role.slug === 'admin'));
  assert.ok(login.body.role_permissions.includes('user_view_all'));

  const profile = await request(app)
    .get('/api/v1/user/profile')
    .set('Authorization', login.body.Authorization);

  assert.equal(profile.status, 200);
  assert.equal(profile.body.data.email, 'admin@test.local');
  assert.equal(profile.body.wallet.balance, 0);
  assert.ok(profile.body.user_types.list.includes('admin'));
  assert.ok(profile.body.features.features);
});

test('register, update profile, change password and login again', async () => {
  const register = await request(app)
    .post('/api/v1/user/register')
    .send({
      email: 'user1@test.local',
      password: 'User@123456',
      first_name: 'Nguyen',
      last_name: 'Van A',
    });

  assert.equal(register.status, 200);
  assert.ok(register.body.Authorization);
  assert.equal(register.body.data.email, 'user1@test.local');
  assert.ok(register.body.roles.some((role) => role.slug === 'user'));

  const token = register.body.Authorization;

  const profileUpdate = await request(app)
    .put('/api/v1/user/profile')
    .set('Authorization', token)
    .send({
      first_name: 'Nguyen',
      last_name: 'Van B',
      email: 'user1@test.local',
      phone_number: '0901234567',
    });

  assert.equal(profileUpdate.status, 200);
  assert.equal(profileUpdate.body.data.last_name, 'Van B');
  assert.equal(profileUpdate.body.data.phone_number, '0901234567');

  const wrongPassword = await request(app)
    .post('/api/v1/user/changePassword')
    .set('Authorization', token)
    .send({
      old_password: 'Wrong@123456',
      new_password: 'NewUser@123456',
      re_new_password: 'NewUser@123456',
    });

  assert.equal(wrongPassword.status, 422);
  assert.equal(wrongPassword.body.msg, 'current.password.invalid');

  const changed = await request(app)
    .post('/api/v1/user/changePassword')
    .set('Authorization', token)
    .send({
      old_password: 'User@123456',
      new_password: 'NewUser@123456',
      re_new_password: 'NewUser@123456',
    });

  assert.equal(changed.status, 200);
  assert.equal(changed.body.message, 'password.changed');

  const login = await request(app)
    .post('/api/v1/user/login')
    .send({ user_name: 'user1@test.local', password: 'NewUser@123456' });

  assert.equal(login.status, 200);
  assert.ok(login.body.Authorization);
});

test('admin user CRUD', async () => {
  const login = await request(app)
    .post('/api/v1/user/login')
    .send({ user_name: 'admin', password: 'Admin@123456' });

  const token = login.body.Authorization;

  const created = await request(app)
    .post('/api/v1/user/users')
    .set('Authorization', token)
    .send({
      email: 'staff@test.local',
      password: 'Staff@123456',
      user_name: 'staff',
      first_name: 'Staff',
      last_name: 'Member',
      phone_number: '0912345678',
      roles: ['wedding_collaborator'],
      is_active: true,
    });

  assert.equal(created.status, 201);
  assert.equal(created.body.data.email, 'staff@test.local');
  assert.ok(created.body.data.roles.some((role) => role.slug === 'wedding_collaborator'));
  const uuid = created.body.data.uuid;

  const list = await request(app)
    .get('/api/v1/user/users?search=staff&page=1&limit=10')
    .set('Authorization', token);

  assert.equal(list.status, 200);
  assert.ok(Array.isArray(list.body.data));
  assert.equal(list.body.data.length, 1);
  assert.equal(list.body.pagination.total, 1);

  const updated = await request(app)
    .put(`/api/v1/user/users/${uuid}`)
    .set('Authorization', token)
    .send({
      first_name: 'Staff Updated',
      is_active: false,
      roles: ['online_card_management'],
    });

  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.first_name, 'Staff Updated');
  assert.equal(updated.body.data.is_active, false);
  assert.ok(updated.body.data.roles.some((role) => role.slug === 'online_card_management'));

  const stats = await request(app)
    .get('/api/v1/user/users/stats')
    .set('Authorization', token);

  assert.equal(stats.status, 200);
  assert.equal(typeof stats.body.data.total, 'number');

  const deleted = await request(app)
    .delete(`/api/v1/user/users/${uuid}`)
    .set('Authorization', token);

  assert.equal(deleted.status, 200);

  const notFound = await request(app)
    .get(`/api/v1/user/users/${uuid}`)
    .set('Authorization', token);

  assert.equal(notFound.status, 404);

  const restored = await request(app)
    .post(`/api/v1/user/users/${uuid}/restore`)
    .set('Authorization', token);

  assert.equal(restored.status, 200);
  assert.equal(restored.body.data.uuid, uuid);
});

test('refresh token rotates with cookie', async () => {
  const agent = request.agent(app);

  const login = await agent
    .post('/api/v1/user/login')
    .send({ user_name: 'admin', password: 'Admin@123456' });

  assert.equal(login.status, 200);

  const refreshed = await agent.get('/api/v1/user/refresh');
  assert.equal(refreshed.status, 200);
  assert.ok(refreshed.body.Authorization);

  const profile = await agent
    .get('/api/v1/user/profile')
    .set('Authorization', refreshed.body.Authorization);

  assert.equal(profile.status, 200);
  assert.equal(profile.body.data.user_name, 'admin');
});
