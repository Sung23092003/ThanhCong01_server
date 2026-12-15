import * as billingService from '../services/billing.service.js';

const success = (res, msg, payload = {}, status = 200) =>
  res.status(status).json({
    code: status,
    status: true,
    msg,
    message: msg,
    ...payload,
  });

export const createOrder = async (req, res) => {
  const result = await billingService.createOrder(req.body, req.user);

  return success(
    res,
    'Tạo đơn hàng thành công',
    {
      data: result.order,
      order: result.order,
      payment: result.payment,
      wallet: result.wallet,
    },
    201,
  );
};

export const listOrders = async (req, res) => {
  const result = await billingService.listOrders(req.query, req.user);

  return success(res, 'Lấy danh sách đơn hàng thành công', {
    data: result.orders,
    orders: result.orders,
    stats: result.stats,
    pagination: result.pagination,
  });
};

export const getOrder = async (req, res) => {
  const identifier =
    req.params.id
    ?? req.query.order_code
    ?? req.query.orderCode
    ?? req.query.order_uuid
    ?? req.query.orderUuid
    ?? req.query.order_id
    ?? req.query.orderId
    ?? req.query.uuid
    ?? req.query.id;

  const result = await billingService.getOrder(identifier, req.user);

  return success(res, 'Lấy thông tin đơn hàng thành công', {
    data: result.order,
    order: result.order,
    payment: result.payment,
    payments: result.payments,
  });
};

export const payWithWallet = async (req, res) => {
  const result = await billingService.payWithWallet(req.body, req.user);

  return success(res, 'Thanh toán bằng ví thành công', {
    data: result.order,
    order: result.order,
    payment: result.payment,
    wallet: result.wallet,
    transaction: result.transaction,
  });
};

export const payWithBank = async (req, res) => {
  const result = await billingService.payWithBank(req.body, req.user);

  return success(res, 'Tạo yêu cầu thanh toán ngân hàng thành công', {
    data: result.payment,
    order: result.order,
    payment: result.payment,
    bank: result.bank,
    vietqr_url: result.bank?.vietqr_url || null,
  });
};

export const listPayments = async (req, res) => {
  const result = await billingService.listPayments(req.query, req.user);

  return success(res, 'Lấy danh sách thanh toán thành công', {
    data: result.payments,
    payments: result.payments,
    stats: result.stats,
    pagination: result.pagination,
  });
};

export const paymentStatus = async (req, res) => {
  const result = await billingService.getPaymentStatus(req.query, req.user);

  return success(res, 'Lấy trạng thái thanh toán thành công', {
    data: result.order,
    order: result.order,
    payment: result.payment,
    payments: result.payments,
    bank: result.bank,
    vietqr_url: result.vietqr_url,
    transfer_content: result.transfer_content,
    amount: result.amount,
    order_code: result.order_code,
    status: result.status,
    payment_status: result.payment_status,
    paid: result.paid,
  });
};

export const confirmPayment = async (req, res) => {
  const result = await billingService.confirmPayment(req.body, req.user);

  return success(res, 'Xác nhận thanh toán thành công', {
    data: result.payment,
    payment: result.payment,
    order: result.order,
    wallet: result.wallet,
    transaction: result.transaction,
  });
};

// SePay webhook: POST /api/v1/payments/sepay/webhook (không auth user,
// xác thực bằng HMAC-SHA256 trên raw body — xem app.js mount express.raw).
export const sepayWebhook = async (req, res) => {
  const rawBody = Buffer.isBuffer(req.body)
    ? req.body
    : Buffer.from(String(req.rawBody || ''), 'utf8');

  const verification = billingService.verifySePayWebhookSignature({
    rawBody,
    signature: req.headers['x-sepay-signature'],
    timestamp: req.headers['x-sepay-timestamp'],
  });

  if (!verification.valid) {
    const status = verification.reason === 'secret_not_configured' ? 503 : 401;
    return res.status(status).json({
      success: false,
      message: verification.reason,
    });
  }

  let payload;
  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return res.status(400).json({ success: false, message: 'invalid_json' });
  }

  const result = await billingService.handleSePayWebhook(payload);

  return res.status(200).json({
    success: true,
    processed: result.processed,
    reason: result.reason,
    order_code: result.order_code || null,
  });
};

export const depositWallet = async (req, res) => {
  const result = await billingService.depositWallet(req.body, req.user);

  return success(
    res,
    'Tạo yêu cầu nạp tiền thành công',
    {
      data: result.payment,
      payment: result.payment,
      bank: result.bank,
    },
    201,
  );
};

export const getWallet = async (req, res) => {
  const result = await billingService.getWallet(req.query, req.user);

  return success(res, 'Lấy thông tin ví thành công', {
    data: result.wallet,
    wallet: result.wallet,
    transactions: result.transactions,
    stats: result.stats,
    pagination: result.pagination,
  });
};

export const listWalletTransactions = async (req, res) => {
  const result = await billingService.listWalletTransactions(req.query, req.user);

  return success(res, 'Lấy lịch sử giao dịch thành công', {
    data: result.transactions,
    transactions: result.transactions,
    wallet: result.wallet,
    stats: result.stats,
    pagination: result.pagination,
  });
};

export const getInvoiceProfiles = async (req, res) => {
  const result = await billingService.getInvoiceProfiles(req.query, req.user);

  return success(res, 'Lấy danh sách hồ sơ hóa đơn thành công', {
    data: result.profiles,
    profiles: result.profiles,
    total: result.total,
  });
};

export const updateInvoiceProfile = async (req, res) => {
  const result = await billingService.updateInvoiceProfile(req.body, req.user);

  return success(res, 'Cập nhật hồ sơ hóa đơn thành công', {
    data: result.profile,
    profile: result.profile,
  });
};

export const createInvoice = async (req, res) => {
  const result = await billingService.createInvoice(req.body, req.user);

  return success(
    res,
    'Tạo hóa đơn thành công',
    {
      data: result.invoice,
      invoice: result.invoice,
      profile: result.profile,
      order: result.order,
    },
    201,
  );
};

export const listInvoices = async (req, res) => {
  const result = await billingService.listInvoices(req.query, req.user);

  return success(res, 'Lấy danh sách hóa đơn thành công', {
    data: result.invoices,
    invoices: result.invoices,
    pagination: result.pagination,
  });
};

export default {
  createOrder,
  listOrders,
  getOrder,
  payWithWallet,
  payWithBank,
  listPayments,
  paymentStatus,
  confirmPayment,
  sepayWebhook,
  depositWallet,
  getWallet,
  listWalletTransactions,
  getInvoiceProfiles,
  updateInvoiceProfile,
  createInvoice,
  listInvoices,
};
