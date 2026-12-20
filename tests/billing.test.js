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
process.env.BANK_CODE = 'VCB';
process.env.BANK_NAME = 'Vietcombank';
process.env.BANK_ACCOUNT_NUMBER = '0123456789';
process.env.BANK_ACCOUNT_NAME = 'NHÀ THIỆP ONLINE';
process.env.BANK_TRANSFER_PREFIX = 'NHÀ THIỆP ONLINE';
// Cố định cấu hình ngân hàng của test này, tránh bị .env thật trên máy dev
// (SEPAY_BANK_CODE=ICB...) ghi đè qua dotenv.
process.env.SEPAY_BANK_CODE = 'VCB';
process.env.SEPAY_BANK_NAME = 'Vietcombank';

const { default: sequelize } = await import('../src/config/database.js');
await import('../src/models/index.js');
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
});

after(async () => {
  await sequelize.close();
});

test('wallet deposit, orders, payments and invoices work end-to-end', async () => {
  const token = await loginAdmin();

  const initialWallet = await request(app)
    .get('/api/v1/user/wallet')
    .set('Authorization', token);
  assert.equal(initialWallet.status, 200);
  assert.equal(initialWallet.body.wallet.balance, 0);
  assert.equal(initialWallet.body.stats.total, 0);

  const deposit = await request(app)
    .post('/api/v1/user/wallet/deposit')
    .set('Authorization', token)
    .send({ amount: 500000 });
  assert.equal(deposit.status, 201);
  assert.equal(deposit.body.payment.payment_type, 'wallet_deposit');
  assert.equal(deposit.body.payment.status, 'pending');
  assert.equal(deposit.body.payment.amount, 500000);
  assert.ok(deposit.body.bank.transfer_content.includes(deposit.body.payment.payment_code));
  const depositCode = deposit.body.payment.payment_code;

  const confirmedDeposit = await request(app)
    .post('/api/v1/user/confirmPayment')
    .set('Authorization', token)
    .send({ payment_code: depositCode, transaction_ref: 'BANK-DEPOSIT-1' });
  assert.equal(confirmedDeposit.status, 200);
  assert.equal(confirmedDeposit.body.payment.status, 'success');
  assert.equal(confirmedDeposit.body.wallet.balance, 500000);
  assert.equal(confirmedDeposit.body.transaction.type, 'deposit');
  assert.equal(confirmedDeposit.body.transaction.direction, 'credit');
  assert.equal(confirmedDeposit.body.transaction.amount, 500000);

  const confirmedAgain = await request(app)
    .post('/api/v1/user/confirmPayment')
    .set('Authorization', token)
    .send({ payment_code: depositCode });
  assert.equal(confirmedAgain.status, 200);
  assert.equal(confirmedAgain.body.wallet.balance, 500000);

  const wallet = await request(app)
    .get('/api/v1/user/wallet')
    .set('Authorization', token);
  assert.equal(wallet.status, 200);
  assert.equal(wallet.body.wallet.balance, 500000);
  assert.equal(wallet.body.stats.total_credit, 500000);
  assert.equal(wallet.body.stats.deposit, 1);
  assert.equal(wallet.body.transactions.length, 1);

  const firstOrder = await request(app)
    .post('/api/v1/user/createOrder')
    .set('Authorization', token)
    .send({
      order_type: 'custom',
      title: 'Gói thiệp cưới cao cấp',
      quantity: 1,
      unit_price: 150000,
      metadata: { source: 'test' },
    });
  assert.equal(firstOrder.status, 201);
  assert.equal(firstOrder.body.order.status, 'pending');
  assert.equal(firstOrder.body.order.total_amount, 150000);
  assert.equal(firstOrder.body.order.amount, 150000);
  assert.equal(firstOrder.body.order.can_pay, true);
  assert.equal(firstOrder.body.order.metadata.source, 'test');
  const firstOrderCode = firstOrder.body.order.order_code;

  const orders = await request(app)
    .get('/api/v1/user/getOrders?status=pending&from=1&to=10')
    .set('Authorization', token);
  assert.equal(orders.status, 200);
  assert.equal(orders.body.data.length, 1);
  assert.equal(orders.body.stats.total, 1);
  assert.equal(orders.body.stats.pending, 1);
  assert.equal(orders.body.pagination.total, 1);

  const paidWithWallet = await request(app)
    .post('/api/v1/user/payWithWallet')
    .set('Authorization', token)
    .send({ order_code: firstOrderCode });
  assert.equal(paidWithWallet.status, 200);
  assert.equal(paidWithWallet.body.order.status, 'paid');
  assert.equal(paidWithWallet.body.order.payment_method, 'wallet');
  assert.equal(paidWithWallet.body.payment.status, 'success');
  assert.equal(paidWithWallet.body.payment.method, 'wallet');
  assert.equal(paidWithWallet.body.wallet.balance, 350000);
  assert.equal(paidWithWallet.body.transaction.direction, 'debit');
  assert.equal(paidWithWallet.body.transaction.amount, 150000);

  const orderDetail = await request(app)
    .get(`/api/v1/user/getOrder?order_code=${firstOrderCode}`)
    .set('Authorization', token);
  assert.equal(orderDetail.status, 200);
  assert.equal(orderDetail.body.order.status, 'paid');
  assert.equal(orderDetail.body.payments.length, 1);

  const status = await request(app)
    .get(`/api/v1/user/paymentStatus?order_code=${firstOrderCode}`)
    .set('Authorization', token);
  assert.equal(status.status, 200);
  assert.equal(status.body.paid, true);
  assert.equal(status.body.payment_status, 'paid');

  const payments = await request(app)
    .get('/api/v1/user/getPayments')
    .set('Authorization', token);
  assert.equal(payments.status, 200);
  assert.equal(payments.body.data.length, 2);
  assert.equal(payments.body.stats.total, 2);
  assert.equal(payments.body.stats.success, 2);

  const depositsOnly = await request(app)
    .get('/api/v1/user/getPayments?payment_type=wallet_deposit')
    .set('Authorization', token);
  assert.equal(depositsOnly.status, 200);
  assert.equal(depositsOnly.body.data.length, 1);

  const secondOrder = await request(app)
    .post('/api/v1/user/createOrder')
    .set('Authorization', token)
    .send({
      order_type: 'custom',
      title: 'Gói thiệp tiết kiệm',
      quantity: 1,
      unit_price: 50000,
    });
  assert.equal(secondOrder.status, 201);
  const secondOrderCode = secondOrder.body.order.order_code;

  const bankPayment = await request(app)
    .post('/api/v1/user/payWithBank')
    .set('Authorization', token)
    .send({ order_code: secondOrderCode });
  assert.equal(bankPayment.status, 200);
  assert.equal(bankPayment.body.payment.status, 'pending');
  assert.equal(bankPayment.body.payment.method, 'bank');
  assert.equal(bankPayment.body.payment.amount, 50000);
  assert.equal(bankPayment.body.bank.bank_code, 'VCB');
  assert.ok(bankPayment.body.bank.transfer_content.includes(secondOrderCode));
  const bankPaymentCode = bankPayment.body.payment.payment_code;

  const confirmedBank = await request(app)
    .post('/api/v1/user/payments/confirm')
    .set('Authorization', token)
    .send({ payment_code: bankPaymentCode, transaction_ref: 'BANK-ORDER-1' });
  assert.equal(confirmedBank.status, 200);
  assert.equal(confirmedBank.body.payment.status, 'success');
  assert.equal(confirmedBank.body.order.status, 'paid');

  const insufficientOrder = await request(app)
    .post('/api/v1/user/createOrder')
    .set('Authorization', token)
    .send({
      order_type: 'custom',
      title: 'Đơn hàng vượt số dư',
      unit_price: 10000000,
    });
  assert.equal(insufficientOrder.status, 201);

  const insufficient = await request(app)
    .post('/api/v1/user/payWithWallet')
    .set('Authorization', token)
    .send({ order_code: insufficientOrder.body.order.order_code });
  assert.equal(insufficient.status, 422);
  assert.equal(insufficient.body.msg, 'wallet.insufficient');

  const invoice = await request(app)
    .post('/api/v1/user/createInvoice')
    .set('Authorization', token)
    .send({
      order_code: secondOrderCode,
      company_name: 'Công ty Nhà Thiệp Online',
      tax_code: '0101234567',
      address: 'Hà Nội',
      email: 'billing@nhathieponline.com',
      phone: '0901234567',
      is_default: true,
    });
  assert.equal(invoice.status, 201);
  assert.equal(invoice.body.invoice.amount, 50000);
  assert.equal(invoice.body.invoice.status, 'paid');
  assert.equal(invoice.body.profile.company_name, 'Công ty Nhà Thiệp Online');
  assert.equal(invoice.body.profile.is_default, true);

  const profiles = await request(app)
    .get('/api/v1/user/getInvoiceProfiles')
    .set('Authorization', token);
  assert.equal(profiles.status, 200);
  assert.equal(profiles.body.profiles.length, 1);

  const profileUuid = profiles.body.profiles[0].uuid;
  const updatedProfile = await request(app)
    .put('/api/v1/user/updateInvoiceProfile')
    .set('Authorization', token)
    .send({ uuid: profileUuid, address: 'TP. Hồ Chí Minh', is_default: true });
  assert.equal(updatedProfile.status, 200);
  assert.equal(updatedProfile.body.profile.address, 'TP. Hồ Chí Minh');

  const invoices = await request(app)
    .get('/api/v1/user/getInvoices')
    .set('Authorization', token);
  assert.equal(invoices.status, 200);
  assert.equal(invoices.body.invoices.length, 1);
  assert.equal(invoices.body.invoices[0].order_code, secondOrderCode);

  const unauthorised = await request(app).get('/api/v1/user/wallet');
  assert.equal(unauthorised.status, 401);
});
