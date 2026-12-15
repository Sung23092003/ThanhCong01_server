import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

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
process.env.BANK_ACCOUNT_NUMBER = '1234567890';
process.env.BANK_ACCOUNT_NAME = 'TEST ACCOUNT';
process.env.BANK_TRANSFER_PREFIX = 'NHATHIEPONLINE';
process.env.SEPAY_WEBHOOK_SECRET = 'test-sepay-secret';
process.env.SEPAY_BANK_CODE = 'ICB';
process.env.SEPAY_BANK_NAME = 'VietinBank';
process.env.SEPAY_BANK_ACCOUNT = '1234567890';
process.env.SEPAY_ACCOUNT_NAME = 'TEST ACCOUNT';
process.env.SEPAY_PAYMENT_PREFIX = 'DH';

const { default: sequelize } = await import('../src/config/database.js');
const models = await import('../src/models/index.js');
await import('../src/models/index.js');
const { seedDatabase } = await import('../src/seeders/seed.js');
const { default: app } = await import('../src/app.js');
const { default: request } = await import('supertest');

const Order = models.Order || (await import('../src/models/order.model.js')).default;
const Payment =
  models.Payment || (await import('../src/models/payment.model.js')).default;

const SECRET = 'test-sepay-secret';

const sign = (rawBody, timestamp, secret = SECRET) =>
  `sha256=${crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex')}`;

const sendWebhook = async (payload, { timestamp, secret } = {}) => {
  const ts = timestamp ?? Math.floor(Date.now() / 1000);
  const raw = JSON.stringify(payload);
  return request(app)
    .post('/api/v1/payments/sepay/webhook')
    .set('Content-Type', 'application/json')
    .set('X-SePay-Timestamp', String(ts))
    .set('X-SePay-Signature', sign(raw, ts, secret))
    .send(raw);
};

const loginAdmin = async () => {
  const response = await request(app)
    .post('/api/v1/user/login')
    .send({ user_name: 'admin', password: 'Admin@123456' });
  assert.equal(response.status, 200);
  return response.body.Authorization;
};

const makeOrder = async (token, amount = 150000) => {
  const created = await request(app)
    .post('/api/v1/user/createOrder')
    .set('Authorization', token)
    .send({
      order_type: 'custom',
      title: 'Gói test SePay',
      quantity: 1,
      unit_price: amount,
    });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  return created.body.order;
};

const sepayPayload = (order, overrides = {}) => ({
  id: 900001,
  gateway: 'VietinBank',
  transactionDate: '2026-12-15 10:00:00',
  accountNumber: '1234567890',
  code: order.order_code,
  content: `SEVQR NHATHIEPONLINE ${order.order_code}`,
  transferType: 'in',
  transferAmount: Number(order.total_amount),
  referenceCode: `SEPAYREF-${order.order_code}`,
  ...overrides,
});

before(async () => {
  await sequelize.sync({ force: true });
  await seedDatabase();
});

after(async () => {
  await sequelize.close();
});

test('webhook hợp lệ: kích hoạt đơn DH, tái dùng payment pending, trả vietqr_url', async () => {
  const token = await loginAdmin();
  const order = await makeOrder(token);
  assert.ok(order.order_code.startsWith('DH'), `order_code phải bắt đầu DH: ${order.order_code}`);

  const bankPay = await request(app)
    .post('/api/v1/user/payWithBank')
    .set('Authorization', token)
    .send({ order_code: order.order_code });
  assert.equal(bankPay.status, 200, JSON.stringify(bankPay.body));
  assert.equal(bankPay.body.payment.status, 'pending');
  assert.match(bankPay.body.bank.vietqr_url, /img\.vietqr\.io\/image\/ICB-1234567890-/);
  assert.match(bankPay.body.bank.vietqr_url, /amount=150000/);
  assert.ok(bankPay.body.vietqr_url);
  const pendingPaymentCode = bankPay.body.payment.payment_code;

  const res = await sendWebhook(sepayPayload(order));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.success, true);
  assert.equal(res.body.processed, true);
  assert.equal(res.body.order_code, order.order_code);

  const paidOrder = await Order.findOne({ where: { order_code: order.order_code } });
  assert.equal(paidOrder.status, 'paid');
  assert.equal(paidOrder.payment_status, 'paid');
  assert.ok(paidOrder.paid_at);

  const payment = await Payment.findOne({ where: { payment_code: pendingPaymentCode } });
  assert.equal(payment.status, 'success');
  assert.equal(payment.provider, 'sepay');
  assert.equal(payment.transaction_ref, `SEPAYREF-${order.order_code}`);
  assert.ok(payment.paid_at);

  const statusRes = await request(app)
    .get(`/api/v1/user/paymentStatus?order_code=${order.order_code}`)
    .set('Authorization', token);
  assert.equal(statusRes.status, 200);
  assert.equal(statusRes.body.paid, true);
  assert.equal(statusRes.body.payment_status, 'paid');
  assert.match(statusRes.body.vietqr_url || '', /img\.vietqr\.io/);
});

test('chữ ký sai bị từ chối 401, đơn giữ nguyên unpaid', async () => {
  const token = await loginAdmin();
  const order = await makeOrder(token);
  const res = await sendWebhook(sepayPayload(order), { secret: 'wrong-secret' });
  assert.equal(res.status, 401);
  assert.equal(res.body.message, 'signature_invalid');

  const row = await Order.findOne({ where: { order_code: order.order_code } });
  assert.equal(row.payment_status, 'unpaid');
});

test('timestamp quá 5 phút bị từ chối dù ký đúng', async () => {
  const token = await loginAdmin();
  const order = await makeOrder(token);
  const res = await sendWebhook(sepayPayload(order), {
    timestamp: Math.floor(Date.now() / 1000) - 3600,
  });
  assert.equal(res.status, 401);
  assert.equal(res.body.message, 'timestamp_expired');
});

test('giao dịch tiền ra (out) bị bỏ qua, không kích hoạt', async () => {
  const token = await loginAdmin();
  const order = await makeOrder(token);
  const res = await sendWebhook(sepayPayload(order, { transferType: 'out' }));
  assert.equal(res.status, 200);
  assert.equal(res.body.processed, false);
  assert.equal(res.body.reason, 'not_credit');

  const row = await Order.findOne({ where: { order_code: order.order_code } });
  assert.equal(row.payment_status, 'unpaid');
});

test('mã đơn không tồn tại và sai số tiền: không kích hoạt', async () => {
  const token = await loginAdmin();
  const order = await makeOrder(token);

  const unknown = await sendWebhook(
    sepayPayload(order, {
      code: 'DH9999999999999999',
      content: 'NHATHIEPONLINE DH9999999999999999',
    }),
  );
  assert.equal(unknown.status, 200);
  assert.equal(unknown.body.processed, false);
  assert.equal(unknown.body.reason, 'order_not_found');

  const wrongAmount = await sendWebhook(
    sepayPayload(order, { transferAmount: 149000 }),
  );
  assert.equal(wrongAmount.status, 200);
  assert.equal(wrongAmount.body.processed, false);
  assert.equal(wrongAmount.body.reason, 'amount_mismatch');

  const row = await Order.findOne({ where: { order_code: order.order_code } });
  assert.equal(row.payment_status, 'unpaid');
  const successPayments = await Payment.count({
    where: { order_id: row.id, status: 'success' },
  });
  assert.equal(successPayments, 0);
});

test('sai số tài khoản nhận bị bỏ qua', async () => {
  const token = await loginAdmin();
  const order = await makeOrder(token);
  const res = await sendWebhook(
    sepayPayload(order, { accountNumber: '9999999999' }),
  );
  assert.equal(res.status, 200);
  assert.equal(res.body.processed, false);
  assert.equal(res.body.reason, 'account_mismatch');
});

test('gửi lặp lại cùng giao dịch: idempotent, chỉ 1 payment success', async () => {
  const token = await loginAdmin();
  const order = await makeOrder(token);
  const payload = sepayPayload(order);

  const first = await sendWebhook(payload);
  assert.equal(first.status, 200);
  assert.equal(first.body.processed, true);

  const second = await sendWebhook(payload);
  assert.equal(second.status, 200);
  assert.equal(second.body.processed, false);
  assert.equal(second.body.success, true);

  const row = await Order.findOne({ where: { order_code: order.order_code } });
  const successPayments = await Payment.count({
    where: { order_id: row.id, status: 'success' },
  });
  assert.equal(successPayments, 1);
});

test('đơn đã thanh toán trước đó: webhook khác không tạo thêm payment success', async () => {
  const token = await loginAdmin();
  const order = await makeOrder(token);

  assert.equal((await sendWebhook(sepayPayload(order))).body.processed, true);

  const again = await sendWebhook(
    sepayPayload(order, { referenceCode: 'SEPAYREF-OTHER-1' }),
  );
  assert.equal(again.status, 200);
  assert.equal(again.body.processed, false);
  assert.equal(again.body.reason, 'already_paid');

  const row = await Order.findOne({ where: { order_code: order.order_code } });
  const successPayments = await Payment.count({
    where: { order_id: row.id, status: 'success' },
  });
  assert.equal(successPayments, 1);
});

test('nội dung dính liền không dấu cách vẫn khớp mã đầy đủ', async () => {
  const token = await loginAdmin();
  const order = await makeOrder(token);
  const res = await sendWebhook(
    sepayPayload(order, { content: `SEVQRNHATHIEPONLINE${order.order_code}` }),
  );
  assert.equal(res.status, 200);
  assert.equal(res.body.processed, true, JSON.stringify(res.body));
});
