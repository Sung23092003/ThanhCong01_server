import crypto from 'node:crypto';
import { Op, fn, col } from 'sequelize';
import sequelize from '../config/database.js';
import env from '../config/env.js';
import Order from '../models/order.model.js';
import Payment from '../models/payment.model.js';
import Wallet from '../models/wallet.model.js';
import WalletTransaction from '../models/walletTransaction.model.js';
import InvoiceProfile from '../models/invoiceProfile.model.js';
import Invoice from '../models/invoice.model.js';
import Template from '../models/template.model.js';
import Invitation from '../models/invitation.model.js';
import User from '../models/user.model.js';
import { isAdminActor } from './guestInteraction.service.js';
import { conflict, forbidden, notFound, validationError } from '../utils/errors.js';
import { buildRangePagination, resolveRange } from '../utils/pagination.js';
import { randomSuffix } from '../utils/crypto.js';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_LIMIT = 500;

const normalizeString = (value, max = 1000) => {
  if (value === undefined || value === null) return null;
  const result = String(value).trim();
  if (!result) return null;
  return result.slice(0, max);
};

const parseList = (value) => {
  if (value === undefined || value === null || value === '') return [];
  const values = Array.isArray(value) ? value : [value];
  return values
    .flatMap((item) => (Array.isArray(item) ? item : String(item).split(',')))
    .map((item) => String(item).trim())
    .filter(Boolean);
};

const parseMoney = (value, fallback = 0) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return fallback;
  return Math.round(parsed * 100) / 100;
};

const parsePositiveInt = (value, fallback = 1, max = 100) => {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, max);
};

const parseBoolean = (value, fallback = false) => {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  const normalized = String(value).trim().toLowerCase();
  if (['1', 'true', 'yes', 'y', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'n', 'off'].includes(normalized)) return false;
  return fallback;
};

const parseJson = (value, fallback = null) => {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

const serializeJson = (value) => {
  if (value === undefined || value === null) return null;
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
};

const ensureActor = (actor) => {
  if (!actor) throw forbidden('forbidden');
  return actor;
};

const isOwner = (record, actor) =>
  Boolean(
    actor
    && (
      (record?.user_id && Number(record.user_id) === Number(actor.id))
      || (record?.user_uuid && actor.uuid && record.user_uuid === actor.uuid)
    ),
  );

const canAccessRecord = (record, actor) =>
  Boolean(actor) && (isAdminActor(actor) || isOwner(record, actor));

const ensureRecordAccess = (record, actor) => {
  ensureActor(actor);
  if (!canAccessRecord(record, actor)) throw notFound('not.found');
};

const buildOwnerWhere = (actor) => {
  const clauses = [];
  if (actor?.uuid) clauses.push({ user_uuid: actor.uuid });
  if (actor?.id) clauses.push({ user_id: actor.id });
  return clauses.length > 0 ? { [Op.or]: clauses } : { id: { [Op.in]: [] } };
};

const buildAccessClauses = (actor, query = {}) => {
  ensureActor(actor);
  const clauses = [];
  if (!isAdminActor(actor)) {
    clauses.push(buildOwnerWhere(actor));
  } else if (query.user_uuid || query.owner_uuid) {
    clauses.push({ user_uuid: query.user_uuid || query.owner_uuid });
  } else if (query.user_id) {
    clauses.push({ user_id: Number.parseInt(query.user_id, 10) });
  }
  return clauses;
};

const dateRangeClause = (query = {}) => {
  const from = query.created_from ?? query.date_from;
  const to = query.created_to ?? query.date_to;
  if (!from && !to) return null;

  const range = {};
  if (from) {
    const date = new Date(from);
    if (!Number.isNaN(date.getTime())) range[Op.gte] = date;
  }
  if (to) {
    const date = new Date(to);
    if (!Number.isNaN(date.getTime())) range[Op.lte] = date;
  }
  return Object.getOwnPropertySymbols(range).length > 0 ? { created_at: range } : null;
};

const formatDateCode = (date = new Date()) => {
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
};

const generateUniqueCode = async (Model, field, prefix, transaction = null) => {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = `${prefix}${formatDateCode()}${randomSuffix(8).toUpperCase()}`;
    const existing = await Model.count({ where: { [field]: code }, transaction });
    if (!existing) return code;
  }
  throw new Error('code.generation.failed');
};

const identifierWhere = (identifier) => {
  const value = normalizeString(identifier, 255);
  if (!value) return null;
  if (UUID_RE.test(value)) return { uuid: value };
  if (/^\d+$/.test(value)) return { id: Number.parseInt(value, 10) };
  return { order_code: value.toUpperCase() };
};

const paymentIdentifierWhere = (identifier) => {
  const value = normalizeString(identifier, 255);
  if (!value) return null;
  if (UUID_RE.test(value)) return { uuid: value };
  if (/^\d+$/.test(value)) return { id: Number.parseInt(value, 10) };
  return { payment_code: value.toUpperCase() };
};

const getOrderIdentifier = (payload = {}, query = {}) =>
  payload.order_code
  ?? payload.orderCode
  ?? payload.code
  ?? payload.order_uuid
  ?? payload.orderUuid
  ?? payload.order_id
  ?? payload.orderId
  ?? payload.uuid
  ?? payload.id
  ?? query.order_code
  ?? query.orderCode
  ?? query.code
  ?? query.order_uuid
  ?? query.orderUuid
  ?? query.order_id
  ?? query.orderId
  ?? query.uuid
  ?? query.id;

const getPaymentIdentifier = (payload = {}, query = {}) =>
  payload.payment_code
  ?? payload.paymentCode
  ?? payload.payment_uuid
  ?? payload.paymentUuid
  ?? payload.payment_id
  ?? payload.paymentId
  ?? payload.uuid
  ?? payload.id
  ?? query.payment_code
  ?? query.paymentCode
  ?? query.payment_uuid
  ?? query.paymentUuid
  ?? query.payment_id
  ?? query.paymentId
  ?? query.uuid
  ?? query.id;

const findOrder = async (identifier, actor, options = {}) => {
  const where = identifierWhere(identifier);
  if (!where) throw validationError('order.identifier.required');

  const order = await Order.findOne({
    where,
    transaction: options.transaction,
    lock: options.lock,
  });
  if (!order) throw notFound('order.not.found');
  ensureRecordAccess(order, actor);
  return order;
};

const findPayment = async (identifier, actor, options = {}) => {
  const where = paymentIdentifierWhere(identifier);
  if (!where) throw validationError('payment.identifier.required');

  const payment = await Payment.findOne({
    where,
    transaction: options.transaction,
    lock: options.lock,
  });
  if (!payment) throw notFound('payment.not.found');
  ensureRecordAccess(payment, actor);
  return payment;
};

const getWalletForUser = async (userId, transaction = null) => {
  const [wallet] = await Wallet.findOrCreate({
    where: { user_id: userId },
    defaults: { balance: 0, frozen_balance: 0, currency: 'VND' },
    transaction,
  });
  return wallet;
};

const serializeWallet = (wallet) => {
  const plain = wallet?.get ? wallet.get({ plain: true }) : wallet;
  if (!plain) return null;
  const balance = Number(plain.balance) || 0;
  const frozenBalance = Number(plain.frozen_balance) || 0;

  return {
    id: plain.id,
    user_id: plain.user_id,
    balance,
    frozen_balance: frozenBalance,
    available_balance: Math.max(0, balance - frozenBalance),
    currency: plain.currency || 'VND',
    created_at: plain.created_at ?? plain.createdAt ?? null,
    updated_at: plain.updated_at ?? plain.updatedAt ?? null,
  };
};

const serializeOrder = (order) => {
  const plain = order?.get ? order.get({ plain: true }) : order;
  if (!plain) return null;
  const totalAmount = Number(plain.total_amount) || 0;
  const status = String(plain.status || 'pending');
  const paymentStatus = String(plain.payment_status || 'unpaid');

  return {
    id: plain.id,
    uuid: plain.uuid,
    order_code: plain.order_code,
    code: plain.order_code,
    user_id: plain.user_id ?? null,
    user_uuid: plain.user_uuid ?? null,
    order_type: plain.order_type,
    template_id: plain.template_id ?? null,
    invitation_id: plain.invitation_id ?? null,
    invoice_profile_id: plain.invoice_profile_id ?? null,
    title: plain.title ?? null,
    description: plain.description ?? null,
    quantity: Number(plain.quantity) || 0,
    unit_price: Number(plain.unit_price) || 0,
    subtotal: Number(plain.subtotal) || 0,
    discount: Number(plain.discount) || 0,
    total_amount: totalAmount,
    amount: totalAmount,
    total: totalAmount,
    currency: plain.currency || 'VND',
    status,
    payment_status: paymentStatus,
    payment_method: plain.payment_method ?? null,
    paid_at: plain.paid_at ?? null,
    expires_at: plain.expires_at ?? null,
    is_paid: status === 'paid' || paymentStatus === 'paid',
    can_pay: totalAmount > 0 && !['paid', 'cancelled', 'expired', 'refunded'].includes(status),
    metadata: parseJson(plain.metadata, null),
    created_at: plain.created_at ?? plain.createdAt ?? null,
    updated_at: plain.updated_at ?? plain.updatedAt ?? null,
  };
};

const serializePayment = (payment) => {
  const plain = payment?.get ? payment.get({ plain: true }) : payment;
  if (!plain) return null;
  const status = String(plain.status || 'pending');

  return {
    id: plain.id,
    uuid: plain.uuid,
    payment_code: plain.payment_code,
    code: plain.payment_code,
    payment_type: plain.payment_type,
    order_id: plain.order_id ?? null,
    order_uuid: plain.order_uuid ?? null,
    order_code: plain.order_code ?? null,
    user_id: plain.user_id ?? null,
    user_uuid: plain.user_uuid ?? null,
    method: plain.method,
    provider: plain.provider ?? null,
    amount: Number(plain.amount) || 0,
    currency: plain.currency || 'VND',
    status,
    paid: status === 'success',
    transaction_ref: plain.transaction_ref ?? null,
    bank_code: plain.bank_code ?? null,
    bank_name: plain.bank_name ?? null,
    account_number: plain.account_number ?? null,
    account_name: plain.account_name ?? null,
    transfer_content: plain.transfer_content ?? null,
    paid_at: plain.paid_at ?? null,
    metadata: parseJson(plain.metadata, null),
    created_at: plain.created_at ?? plain.createdAt ?? null,
    updated_at: plain.updated_at ?? plain.updatedAt ?? null,
  };
};

const serializeWalletTransaction = (transaction) => {
  const plain = transaction?.get ? transaction.get({ plain: true }) : transaction;
  if (!plain) return null;

  return {
    id: plain.id,
    uuid: plain.uuid,
    wallet_id: plain.wallet_id,
    user_id: plain.user_id ?? null,
    user_uuid: plain.user_uuid ?? null,
    type: plain.type,
    direction: plain.direction,
    amount: Number(plain.amount) || 0,
    balance_before: Number(plain.balance_before) || 0,
    balance_after: Number(plain.balance_after) || 0,
    currency: plain.currency || 'VND',
    status: plain.status,
    reference_type: plain.reference_type ?? null,
    reference_id: plain.reference_id ?? null,
    reference_code: plain.reference_code ?? null,
    description: plain.description ?? null,
    metadata: parseJson(plain.metadata, null),
    created_at: plain.created_at ?? plain.createdAt ?? null,
    updated_at: plain.updated_at ?? plain.updatedAt ?? null,
  };
};

const serializeInvoiceProfile = (profile) => {
  const plain = profile?.get ? profile.get({ plain: true }) : profile;
  if (!plain) return null;

  return {
    id: plain.id,
    uuid: plain.uuid,
    user_id: plain.user_id ?? null,
    user_uuid: plain.user_uuid ?? null,
    company_name: plain.company_name ?? null,
    name: plain.company_name ?? null,
    tax_code: plain.tax_code ?? null,
    address: plain.address ?? null,
    email: plain.email ?? null,
    phone: plain.phone ?? null,
    bank_name: plain.bank_name ?? null,
    bank_account: plain.bank_account ?? null,
    is_default: Boolean(plain.is_default),
    metadata: parseJson(plain.metadata, null),
    created_at: plain.created_at ?? plain.createdAt ?? null,
    updated_at: plain.updated_at ?? plain.updatedAt ?? null,
  };
};

const serializeInvoice = (invoice) => {
  const plain = invoice?.get ? invoice.get({ plain: true }) : invoice;
  if (!plain) return null;

  return {
    id: plain.id,
    uuid: plain.uuid,
    invoice_code: plain.invoice_code,
    code: plain.invoice_code,
    order_id: plain.order_id ?? null,
    order_uuid: plain.order_uuid ?? null,
    order_code: plain.order_code ?? null,
    user_id: plain.user_id ?? null,
    user_uuid: plain.user_uuid ?? null,
    invoice_profile_id: plain.invoice_profile_id ?? null,
    company_name: plain.company_name ?? null,
    name: plain.company_name ?? null,
    tax_code: plain.tax_code ?? null,
    address: plain.address ?? null,
    email: plain.email ?? null,
    phone: plain.phone ?? null,
    amount: Number(plain.amount) || 0,
    currency: plain.currency || 'VND',
    status: plain.status,
    issued_at: plain.issued_at ?? null,
    metadata: parseJson(plain.metadata, null),
    created_at: plain.created_at ?? plain.createdAt ?? null,
    updated_at: plain.updated_at ?? plain.updatedAt ?? null,
  };
};

const buildVietQrUrl = ({ bankCode, accountNumber, accountName, amount, transferContent } = {}) => {
  const account = String(accountNumber || '').trim();
  const money = Number(amount) || 0;
  if (!account || money <= 0) return null;

  const params = new URLSearchParams({
    amount: String(Math.round(money)),
    addInfo: String(transferContent || ''),
  });
  if (accountName) params.set('accountName', String(accountName));

  return `https://img.vietqr.io/image/${encodeURIComponent(bankCode || '')}-${encodeURIComponent(account)}-compact2.jpg?${params.toString()}`;
};

const SEPAY_TRANSFER_CONTENT_PREFIX = 'SEVQR';

const formatTransferContent = (code) =>
  `${SEPAY_TRANSFER_CONTENT_PREFIX} ${env.payment.transferPrefix} ${code}`;

const getBankInfo = (order = null, amount = 0) => {
  const transferContent = order
    ? formatTransferContent(order.order_code)
    : formatTransferContent('NAPVI');
  const bankCode = env.payment.sepay.bankCode;
  const accountNumber = env.payment.sepay.bankAccount;
  const accountName = env.payment.sepay.accountName;
  const money = Number(amount) || 0;

  return {
    bank_code: bankCode,
    bank_name: env.payment.sepay.bankName,
    account_number: accountNumber,
    account_name: accountName,
    amount: money,
    currency: order?.currency || 'VND',
    transfer_content: transferContent,
    vietqr_url: buildVietQrUrl({
      bankCode,
      accountNumber,
      accountName,
      amount: money,
      transferContent,
    }),
  };
};

// Trích các ứng viên order_code từ nội dung chuyển khoản (kể cả khi ngân
// hàng bỏ dấu cách: "SEVQR NHATHIEPONLINE DH2026..." -> "SEVQRNHATHIEPONLINEDH2026...").
const extractOrderCodeCandidates = (text) => {
  const raw = String(text || '').toUpperCase();
  const prefixes = [
    SEPAY_TRANSFER_CONTENT_PREFIX,
    env.payment.transferPrefix,
    env.payment.sepay.paymentPrefix,
  ]
    .map((value) => String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, ''))
    .filter(Boolean);

  const candidates = [];
  const seen = new Set();
  const push = (value) => {
    const code = String(value || '').trim();
    if (code.length < 6 || seen.has(code)) return;
    seen.add(code);
    candidates.push(code);
  };

  // Lột lần lượt mọi prefix đầu chuỗi (SEVQR -> NHATHIEPONLINE -> DH...),
  // mỗi kết quả trung gian đều là ứng viên để tra cứu.
  const pushStripped = (value) => {
    let current = String(value || '');
    push(current);
    let changed = true;
    while (changed) {
      changed = false;
      for (const prefix of prefixes) {
        if (current.startsWith(prefix) && current.length > prefix.length) {
          current = current.slice(prefix.length);
          push(current);
          changed = true;
          break;
        }
      }
    }
  };

  for (const token of raw.match(/[A-Z0-9]+/g) || []) {
    pushStripped(token);
  }

  const merged = raw.replace(/[^A-Z0-9]/g, '');
  if (merged) pushStripped(merged);

  return candidates;
};

const findTemplate = async (identifier) => {
  const value = normalizeString(identifier, 255);
  if (!value) return null;
  let where;
  if (UUID_RE.test(value)) where = { uuid: value };
  else if (/^\d+$/.test(value)) where = { id: Number.parseInt(value, 10) };
  else where = { slug: value.toLowerCase() };

  const template = await Template.findOne({ where });
  if (!template) throw notFound('template.not.found');
  return template;
};

const findInvitation = async (identifier) => {
  const value = normalizeString(identifier, 255);
  if (!value) return null;
  let where;
  if (UUID_RE.test(value)) where = { uuid: value };
  else if (/^\d+$/.test(value)) where = { id: Number.parseInt(value, 10) };
  else where = { slug: value.toLowerCase() };

  const invitation = await Invitation.findOne({ where });
  if (!invitation) throw notFound('invitation.not.found');
  return invitation;
};

const getTargetUser = async (actor, query = {}) => {
  ensureActor(actor);
  const identifier = query.user_uuid
    ?? query.userUuid
    ?? query.user_id
    ?? query.userId;
  if (!identifier) return actor;

  if (!isAdminActor(actor)) {
    if (
      String(identifier) !== String(actor.uuid)
      && String(identifier) !== String(actor.id)
    ) {
      throw forbidden('forbidden');
    }
    return actor;
  }

  const value = String(identifier).trim();
  const where = UUID_RE.test(value) ? { uuid: value } : { id: Number.parseInt(value, 10) };
  const user = await User.findOne({ where });
  if (!user) throw notFound('user.not.found');
  return user;
};

const buildOrderStats = async (clauses) => {
  const where = clauses.length > 0 ? { [Op.and]: clauses } : {};
  const rows = await Order.findAll({
    where,
    attributes: [
      'status',
      'payment_status',
      [fn('COUNT', col('id')), 'total'],
      [fn('SUM', col('total_amount')), 'amount'],
    ],
    group: ['status', 'payment_status'],
    raw: true,
  });

  const stats = {
    total: 0,
    total_amount: 0,
    paid: 0,
    pending: 0,
    cancelled: 0,
    expired: 0,
    failed: 0,
    refunded: 0,
    unpaid: 0,
    revenue: 0,
  };

  for (const row of rows) {
    const total = Number(row.total) || 0;
    const amount = Number(row.amount) || 0;
    const status = String(row.status || 'pending');
    const paymentStatus = String(row.payment_status || 'unpaid');

    stats.total += total;
    stats.total_amount += amount;
    if (Object.prototype.hasOwnProperty.call(stats, status)) stats[status] += total;
    if (Object.prototype.hasOwnProperty.call(stats, paymentStatus)) stats[paymentStatus] += total;
    if (paymentStatus === 'paid') stats.revenue += amount;
  }

  stats.summary = {
    total: stats.total,
    total_amount: stats.total_amount,
    paid: stats.paid,
    pending: stats.pending,
    revenue: stats.revenue,
  };

  return stats;
};

export const createOrder = async (payload = {}, actor = null) => {
  ensureActor(actor);

  const templateIdentifier =
    payload.template_id
    ?? payload.templateId
    ?? payload.template_uuid
    ?? payload.templateUuid
    // Luồng mua mẫu từ editor publish-gate gửi { item: 'template_purchase', item_id }.
    ?? ((payload.item === 'template_purchase' || payload.type === 'purchase')
      ? (payload.item_id ?? payload.itemId)
      : null);
  const invitationIdentifier = payload.invitation_id
    ?? payload.invitationId
    ?? payload.invitation_uuid
    ?? payload.invitationUuid;

  const [template, invitation] = await Promise.all([
    templateIdentifier ? findTemplate(templateIdentifier) : null,
    invitationIdentifier ? findInvitation(invitationIdentifier) : null,
  ]);

  if (invitation) {
    ensureRecordAccess(invitation, actor);
  }

  const quantity = parsePositiveInt(payload.quantity ?? payload.qty, 1, 100);
  const explicitUnitPrice = payload.unit_price ?? payload.unitPrice ?? payload.price;
  const explicitTotal = payload.total_amount ?? payload.totalAmount ?? payload.amount;

  let unitPrice = 0;
  if (template) {
    unitPrice = parseMoney(template.price);
  } else if (explicitUnitPrice !== undefined && explicitUnitPrice !== null) {
    unitPrice = parseMoney(explicitUnitPrice);
  } else if (explicitTotal !== undefined && explicitTotal !== null) {
    unitPrice = parseMoney(explicitTotal) / quantity;
  }
  unitPrice = parseMoney(unitPrice);

  const subtotal = parseMoney(unitPrice * quantity);
  const discount = Math.min(
    parseMoney(payload.discount ?? payload.discount_amount ?? payload.discountAmount),
    subtotal,
  );
  const totalAmount = parseMoney(subtotal - discount);
  const currency = normalizeString(payload.currency, 10) || 'VND';
  const orderType = normalizeString(
    payload.order_type ?? payload.orderType,
    50,
  )?.toLowerCase() || (invitation ? 'invitation' : template ? 'template' : 'custom');
  const title = normalizeString(
    payload.title
    ?? payload.name
    ?? template?.name
    ?? invitation?.title
    ?? 'Đơn hàng',
    255,
  );
  const description = normalizeString(
    payload.description ?? payload.note,
    50000,
  );
  const orderCode = await generateUniqueCode(
    Order,
    'order_code',
    env.payment.sepay.paymentPrefix,
  );
  const now = new Date();
  const expiresAt = new Date(now.getTime() + env.payment.orderExpiresMinutes * 60 * 1000);
  const isFree = totalAmount <= 0;

  const order = await Order.create({
    order_code: orderCode,
    user_id: actor.id,
    user_uuid: actor.uuid,
    order_type: orderType,
    template_id: template?.id ?? null,
    invitation_id: invitation?.id ?? null,
    title,
    description,
    quantity,
    unit_price: unitPrice,
    subtotal,
    discount,
    total_amount: totalAmount,
    currency,
    status: isFree ? 'paid' : 'pending',
    payment_status: isFree ? 'paid' : 'unpaid',
    payment_method: isFree ? 'free' : null,
    paid_at: isFree ? now : null,
    expires_at: expiresAt,
    metadata: serializeJson(payload.metadata),
  });

  let payment = null;
  if (isFree) {
    const paymentCode = await generateUniqueCode(Payment, 'payment_code', 'PAY');
    payment = await Payment.create({
      payment_code: paymentCode,
      payment_type: 'order_payment',
      order_id: order.id,
      order_uuid: order.uuid,
      order_code: order.order_code,
      user_id: actor.id,
      user_uuid: actor.uuid,
      method: 'free',
      provider: 'system',
      amount: 0,
      currency,
      status: 'success',
      paid_at: now,
      metadata: serializeJson({ reason: 'free_order' }),
    });
  }

  return {
    order: serializeOrder(order),
    payment: serializePayment(payment),
    wallet: null,
  };
};

export const listOrders = async (query = {}, actor = null) => {
  ensureActor(actor);
  const range = resolveRange(query, { defaultLimit: 20, maxLimit: MAX_LIMIT });
  const clauses = buildAccessClauses(actor, query);

  const statuses = parseList(query.status ?? query['status[]']);
  if (statuses.length === 1) clauses.push({ status: statuses[0].toLowerCase() });
  else if (statuses.length > 1) clauses.push({ status: { [Op.in]: statuses.map((item) => item.toLowerCase()) } });

  const paymentStatuses = parseList(query.payment_status ?? query.paymentStatus ?? query['payment_status[]']);
  if (paymentStatuses.length === 1) clauses.push({ payment_status: paymentStatuses[0].toLowerCase() });
  else if (paymentStatuses.length > 1) {
    clauses.push({ payment_status: { [Op.in]: paymentStatuses.map((item) => item.toLowerCase()) } });
  }

  const orderType = normalizeString(query.order_type ?? query.orderType, 50);
  if (orderType) clauses.push({ order_type: orderType.toLowerCase() });

  const keyword = normalizeString(query.keyword ?? query.search ?? query.q, 200);
  if (keyword) {
    const like = { [Op.like]: `%${keyword}%` };
    clauses.push({
      [Op.or]: [
        { order_code: like },
        { title: like },
        { description: like },
      ],
    });
  }

  const dateClause = dateRangeClause(query);
  if (dateClause) clauses.push(dateClause);

  const where = clauses.length > 0 ? { [Op.and]: clauses } : {};
  const [result, stats] = await Promise.all([
    Order.findAndCountAll({
      where,
      order: [['created_at', 'DESC'], ['id', 'DESC']],
      limit: range.limit,
      offset: range.offset,
    }),
    buildOrderStats(clauses),
  ]);

  return {
    orders: result.rows.map(serializeOrder),
    stats,
    pagination: buildRangePagination({
      page: range.page,
      limit: range.limit,
      total: Number(result.count) || 0,
      from: range.from,
      to: range.to,
    }),
  };
};

export const getOrder = async (identifier, actor = null) => {
  const order = await findOrder(identifier, actor);
  const payments = await Payment.findAll({
    where: { order_id: order.id },
    order: [['created_at', 'DESC'], ['id', 'DESC']],
  });

  return {
    order: serializeOrder(order),
    payments: payments.map(serializePayment),
    payment: serializePayment(payments[0] || null),
  };
};

const buildPaymentStats = async (clauses) => {
  const where = clauses.length > 0 ? { [Op.and]: clauses } : {};
  const rows = await Payment.findAll({
    where,
    attributes: [
      'status',
      [fn('COUNT', col('id')), 'total'],
      [fn('SUM', col('amount')), 'amount'],
    ],
    group: ['status'],
    raw: true,
  });

  const stats = {
    total: 0,
    total_amount: 0,
    success: 0,
    pending: 0,
    failed: 0,
    cancelled: 0,
    refunded: 0,
    success_amount: 0,
  };

  for (const row of rows) {
    const total = Number(row.total) || 0;
    const amount = Number(row.amount) || 0;
    const status = String(row.status || 'pending');
    stats.total += total;
    stats.total_amount += amount;
    if (Object.prototype.hasOwnProperty.call(stats, status)) stats[status] += total;
    if (status === 'success') stats.success_amount += amount;
  }

  return stats;
};

export const listPayments = async (query = {}, actor = null) => {
  ensureActor(actor);
  const range = resolveRange(query, { defaultLimit: 20, maxLimit: MAX_LIMIT });
  const clauses = buildAccessClauses(actor, query);

  const statuses = parseList(query.status ?? query['status[]']);
  if (statuses.length === 1) clauses.push({ status: statuses[0].toLowerCase() });
  else if (statuses.length > 1) clauses.push({ status: { [Op.in]: statuses.map((item) => item.toLowerCase()) } });

  const methods = parseList(query.method ?? query.payment_method ?? query.paymentMethod);
  if (methods.length === 1) clauses.push({ method: methods[0].toLowerCase() });
  else if (methods.length > 1) clauses.push({ method: { [Op.in]: methods.map((item) => item.toLowerCase()) } });

  const paymentType = normalizeString(query.payment_type ?? query.paymentType, 30);
  if (paymentType) clauses.push({ payment_type: paymentType.toLowerCase() });

  const orderCode = normalizeString(query.order_code ?? query.orderCode, 100);
  if (orderCode) clauses.push({ order_code: orderCode.toUpperCase() });

  const keyword = normalizeString(query.keyword ?? query.search ?? query.q, 200);
  if (keyword) {
    const like = { [Op.like]: `%${keyword}%` };
    clauses.push({
      [Op.or]: [
        { payment_code: like },
        { transaction_ref: like },
        { order_code: like },
      ],
    });
  }

  const dateClause = dateRangeClause(query);
  if (dateClause) clauses.push(dateClause);

  const where = clauses.length > 0 ? { [Op.and]: clauses } : {};
  const [result, stats] = await Promise.all([
    Payment.findAndCountAll({
      where,
      order: [['created_at', 'DESC'], ['id', 'DESC']],
      limit: range.limit,
      offset: range.offset,
    }),
    buildPaymentStats(clauses),
  ]);

  return {
    payments: result.rows.map(serializePayment),
    stats,
    pagination: buildRangePagination({
      page: range.page,
      limit: range.limit,
      total: Number(result.count) || 0,
      from: range.from,
      to: range.to,
    }),
  };
};

export const getPaymentStatus = async (query = {}, actor = null) => {
  ensureActor(actor);
  const identifier = getOrderIdentifier({}, query) ?? getPaymentIdentifier({}, query);

  let order = null;
  let payment = null;

  try {
    order = await findOrder(identifier, actor);
  } catch (error) {
    if (error?.status !== 404) throw error;
  }

  // Frontend có thể gửi nguyên transfer_content ("PREFIX DH...") thay vì
  // order_code trần: thử tách token và tra theo mã đầy đủ trong DB.
  if (!order && identifier) {
    for (const candidate of extractOrderCodeCandidates(identifier)) {
      try {
        order = await findOrder(candidate, actor);
        break;
      } catch (error) {
        if (error?.status !== 404) throw error;
      }
    }
  }

  if (!order) {
    const paymentIdentifier = getPaymentIdentifier({}, query) ?? identifier;
    payment = await findPayment(paymentIdentifier, actor);
    if (payment.order_id) {
      order = await Order.findByPk(payment.order_id);
      if (order) ensureRecordAccess(order, actor);
    }
  }

  const payments = order
    ? await Payment.findAll({
      where: { order_id: order.id },
      order: [['created_at', 'DESC'], ['id', 'DESC']],
    })
    : payment
      ? [payment]
      : [];

  const latestPayment = payments[0] || null;
  const status = order?.status || (latestPayment?.status === 'success' ? 'paid' : 'pending');

  const bankAmount =
    Number(latestPayment?.amount) || Number(order?.total_amount) || 0;
  const bank = {
    bank_code: latestPayment?.bank_code || env.payment.sepay.bankCode,
    bank_name: latestPayment?.bank_name || env.payment.sepay.bankName,
    account_number: latestPayment?.account_number || env.payment.sepay.bankAccount,
    account_name: latestPayment?.account_name || env.payment.sepay.accountName,
    amount: bankAmount,
    currency: latestPayment?.currency || order?.currency || 'VND',
    transfer_content:
      latestPayment?.transfer_content ||
      (order ? formatTransferContent(order.order_code) : null),
  };
  bank.vietqr_url = buildVietQrUrl({
    bankCode: bank.bank_code,
    accountNumber: bank.account_number,
    accountName: bank.account_name,
    amount: bank.amount,
    transferContent: bank.transfer_content,
  });

  return {
    order: serializeOrder(order),
    payment: serializePayment(latestPayment),
    payments: payments.map(serializePayment),
    bank,
    vietqr_url: bank.vietqr_url,
    transfer_content: bank.transfer_content,
    amount: bankAmount,
    order_code: order?.order_code || latestPayment?.order_code || null,
    status,
    payment_status: order?.payment_status || (latestPayment?.status === 'success' ? 'paid' : 'unpaid'),
    paid: Boolean(order?.payment_status === 'paid' || latestPayment?.status === 'success'),
  };
};

const createWalletTransaction = async ({
  wallet,
  user,
  type,
  direction,
  amount,
  balanceBefore,
  balanceAfter,
  referenceType,
  referenceId,
  referenceCode,
  description,
  metadata,
  transaction,
}) => WalletTransaction.create(
  {
    wallet_id: wallet.id,
    user_id: user.id,
    user_uuid: user.uuid,
    type,
    direction,
    amount,
    balance_before: balanceBefore,
    balance_after: balanceAfter,
    currency: wallet.currency || 'VND',
    status: 'success',
    reference_type: referenceType || null,
    reference_id: referenceId || null,
    reference_code: referenceCode || null,
    description: description || null,
    metadata: serializeJson(metadata),
  },
  { transaction },
);

const debitWallet = async ({
  wallet,
  user,
  amount,
  referenceType,
  referenceId,
  referenceCode,
  description,
  metadata,
  transaction,
}) => {
  const balanceBefore = Number(wallet.balance) || 0;
  if (balanceBefore < amount) throw validationError('wallet.insufficient');
  const balanceAfter = parseMoney(balanceBefore - amount);

  await wallet.update({ balance: balanceAfter }, { transaction });
  const walletTransaction = await createWalletTransaction({
    wallet,
    user,
    type: 'payment',
    direction: 'debit',
    amount,
    balanceBefore,
    balanceAfter,
    referenceType,
    referenceId,
    referenceCode,
    description,
    metadata,
    transaction,
  });

  return { wallet, transaction: walletTransaction, balanceBefore, balanceAfter };
};

const creditWallet = async ({
  wallet,
  user,
  amount,
  type = 'deposit',
  referenceType,
  referenceId,
  referenceCode,
  description,
  metadata,
  transaction,
}) => {
  const balanceBefore = Number(wallet.balance) || 0;
  const balanceAfter = parseMoney(balanceBefore + amount);

  await wallet.update({ balance: balanceAfter }, { transaction });
  const walletTransaction = await createWalletTransaction({
    wallet,
    user,
    type,
    direction: 'credit',
    amount,
    balanceBefore,
    balanceAfter,
    referenceType,
    referenceId,
    referenceCode,
    description,
    metadata,
    transaction,
  });

  return { wallet, transaction: walletTransaction, balanceBefore, balanceAfter };
};

const markOrderPaid = async (order, payment, transaction) => {
  const now = new Date();
  if (payment.status !== 'success') {
    await payment.update({ status: 'success', paid_at: now }, { transaction });
  }
  if (order.status !== 'paid' || order.payment_status !== 'paid') {
    await order.update(
      {
        status: 'paid',
        payment_status: 'paid',
        payment_method: payment.method,
        paid_at: now,
      },
      { transaction },
    );
  }
};

export const payWithWallet = async (payload = {}, actor = null) => {
  ensureActor(actor);
  const identifier = getOrderIdentifier(payload);

  const result = await sequelize.transaction(async (transaction) => {
    const order = await findOrder(identifier, actor, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (order.status === 'paid' || order.payment_status === 'paid') {
      throw conflict('order.already.paid');
    }
    if (['cancelled', 'expired', 'refunded', 'failed'].includes(order.status)) {
      throw validationError('order.not.payable');
    }

    const totalAmount = Number(order.total_amount) || 0;
    if (totalAmount <= 0) {
      throw validationError('order.not.payable');
    }

    const wallet = await getWalletForUser(actor.id, transaction);
    const paymentCode = await generateUniqueCode(Payment, 'payment_code', 'PAY', transaction);
    const now = new Date();

    const payment = await Payment.create(
      {
        payment_code: paymentCode,
        payment_type: 'order_payment',
        order_id: order.id,
        order_uuid: order.uuid,
        order_code: order.order_code,
        user_id: actor.id,
        user_uuid: actor.uuid,
        method: 'wallet',
        provider: 'wallet',
        amount: totalAmount,
        currency: order.currency || 'VND',
        status: 'success',
        paid_at: now,
        metadata: serializeJson({ wallet_id: wallet.id }),
      },
      { transaction },
    );

    const debit = await debitWallet({
      wallet,
      user: actor,
      amount: totalAmount,
      referenceType: 'payment',
      referenceId: payment.uuid,
      referenceCode: payment.payment_code,
      description: `Thanh toán đơn hàng ${order.order_code}`,
      metadata: { order_code: order.order_code },
      transaction,
    });

    await markOrderPaid(order, payment, transaction);

    return {
      order,
      payment,
      wallet: debit.wallet,
      transaction: debit.transaction,
    };
  });

  return {
    order: serializeOrder(result.order),
    payment: serializePayment(result.payment),
    wallet: serializeWallet(result.wallet),
    transaction: serializeWalletTransaction(result.transaction),
  };
};

export const payWithBank = async (payload = {}, actor = null) => {
  ensureActor(actor);
  const identifier = getOrderIdentifier(payload);

  const result = await sequelize.transaction(async (transaction) => {
    const order = await findOrder(identifier, actor, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (order.status === 'paid' || order.payment_status === 'paid') {
      throw conflict('order.already.paid');
    }
    if (['cancelled', 'expired', 'refunded', 'failed'].includes(order.status)) {
      throw validationError('order.not.payable');
    }

    const totalAmount = Number(order.total_amount) || 0;
    const paymentCode = await generateUniqueCode(Payment, 'payment_code', 'PAY', transaction);
    const bank = getBankInfo(order, totalAmount);
    const now = new Date();

    const payment = await Payment.create(
      {
        payment_code: paymentCode,
        payment_type: 'order_payment',
        order_id: order.id,
        order_uuid: order.uuid,
        order_code: order.order_code,
        user_id: actor.id,
        user_uuid: actor.uuid,
        method: 'bank',
        provider: normalizeString(payload.provider, 50) || 'bank_transfer',
        amount: totalAmount,
        currency: order.currency || 'VND',
        status: env.payment.autoConfirm ? 'success' : 'pending',
        bank_code: bank.bank_code,
        bank_name: bank.bank_name,
        account_number: bank.account_number,
        account_name: bank.account_name,
        transfer_content: bank.transfer_content,
        transaction_ref: normalizeString(payload.transaction_ref ?? payload.transactionRef, 191),
        paid_at: env.payment.autoConfirm ? now : null,
        metadata: serializeJson(payload.metadata),
      },
      { transaction },
    );

    if (env.payment.autoConfirm) {
      await markOrderPaid(order, payment, transaction);
    } else if (!order.payment_method) {
      await order.update({ payment_method: 'bank' }, { transaction });
    }

    return { order, payment, bank };
  });

  return {
    order: serializeOrder(result.order),
    payment: serializePayment(result.payment),
    bank: result.bank,
  };
};

export const confirmPayment = async (payload = {}, actor = null) => {
  ensureActor(actor);
  if (!isAdminActor(actor)) throw forbidden('forbidden');

  const identifier = getPaymentIdentifier(payload);
  const result = await sequelize.transaction(async (transaction) => {
    const payment = await findPayment(identifier, actor, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (payment.status === 'success') {
      let order = null;
      if (payment.order_id) order = await Order.findByPk(payment.order_id, { transaction });
      const wallet = payment.payment_type === 'wallet_deposit'
        ? await getWalletForUser(payment.user_id, transaction)
        : null;
      return { payment, order, wallet, transaction: null };
    }
    if (payment.status !== 'pending') {
      throw validationError('payment.not.pending');
    }

    let order = null;
    let wallet = null;
    let walletTransaction = null;
    const now = new Date();

    if (payment.payment_type === 'wallet_deposit') {
      const user = await User.findByPk(payment.user_id, { transaction });
      if (!user) throw notFound('user.not.found');
      wallet = await getWalletForUser(payment.user_id, transaction);
      const credit = await creditWallet({
        wallet,
        user,
        amount: Number(payment.amount) || 0,
        type: 'deposit',
        referenceType: 'payment',
        referenceId: payment.uuid,
        referenceCode: payment.payment_code,
        description: `Nạp tiền vào ví (${payment.payment_code})`,
        metadata: { payment_code: payment.payment_code },
        transaction,
      });
      wallet = credit.wallet;
      walletTransaction = credit.transaction;
      await payment.update(
        {
          status: 'success',
          paid_at: now,
          transaction_ref: normalizeString(payload.transaction_ref ?? payload.transactionRef, 191)
            || payment.transaction_ref,
        },
        { transaction },
      );
    } else {
      if (payment.order_id) {
        order = await Order.findByPk(payment.order_id, { transaction, lock: transaction.LOCK.UPDATE });
        if (!order) throw notFound('order.not.found');
        await markOrderPaid(order, payment, transaction);
      } else {
        await payment.update({ status: 'success', paid_at: now }, { transaction });
      }
    }

    return { payment, order, wallet, transaction: walletTransaction };
  });

  return {
    payment: serializePayment(result.payment),
    order: serializeOrder(result.order),
    wallet: serializeWallet(result.wallet),
    transaction: serializeWalletTransaction(result.transaction),
  };
};

// ── SePay webhook ───────────────────────────────────────────────────────────
// Xác thực theo tài liệu SePay: HMAC-SHA256 của chuỗi "{timestamp}.{raw_body}"
// bằng SEPAY_WEBHOOK_SECRET, header `X-SePay-Signature: sha256={hex}`.
// So sánh constant-time, từ chối timestamp lệch quá dung sai (mặc định 5 phút).
export const verifySePayWebhookSignature = ({
  rawBody,
  signature,
  timestamp,
  secret = env.payment.sepay.webhookSecret,
  toleranceSeconds = env.payment.sepay.timestampToleranceSeconds,
  nowSeconds = Math.floor(Date.now() / 1000),
} = {}) => {
  if (!secret) return { valid: false, reason: 'secret_not_configured' };

  const ts = Number.parseInt(String(timestamp ?? ''), 10);
  if (!Number.isFinite(ts)) return { valid: false, reason: 'timestamp_invalid' };
  if (Math.abs(nowSeconds - ts) > toleranceSeconds) {
    return { valid: false, reason: 'timestamp_expired' };
  }

  const body = Buffer.isBuffer(rawBody)
    ? rawBody
    : Buffer.from(String(rawBody ?? ''), 'utf8');
  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(`${ts}.`)
    .update(body)
    .digest('hex');
  const providedHex = String(signature || '')
    .trim()
    .replace(/^sha256=/i, '')
    .toLowerCase();

  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const providedBuf = Buffer.from(providedHex, 'utf8');
  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return { valid: false, reason: 'signature_invalid' };
  }

  return { valid: true };
};

const normalizeAccountDigits = (value) => String(value ?? '').replace(/\D/g, '');

const parseSePayTransactionDate = (value) => {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const parsed = new Date(raw.includes('T') ? raw : raw.replace(' ', 'T'));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

// Chỉ xử lý thanh toán đơn hàng (order_payment). Nạp ví (wallet_deposit)
// không đi qua webhook này: content chứa payment_code PAY... không khớp
// order_code nào nên bị bỏ qua "order_not_found", ví không bị đụng tới.
export const handleSePayWebhook = async (payload = {}) => {
  if (String(payload.transferType || '').toLowerCase() !== 'in') {
    return { processed: false, reason: 'not_credit' };
  }

  const expectedAccount = normalizeAccountDigits(env.payment.sepay.bankAccount);
  if (
    expectedAccount &&
    normalizeAccountDigits(payload.accountNumber) !== expectedAccount
  ) {
    return { processed: false, reason: 'account_mismatch' };
  }

  const amount = Number(payload.transferAmount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { processed: false, reason: 'invalid_amount' };
  }

  const transactionRef =
    normalizeString(payload.referenceCode, 191) ||
    normalizeString(payload.id, 191) ||
    null;

  const candidates = [
    ...extractOrderCodeCandidates(payload.code),
    ...extractOrderCodeCandidates(payload.content),
  ];

  let locatedOrder = null;
  for (const candidate of candidates) {
    locatedOrder = await Order.findOne({ where: { order_code: candidate } });
    if (locatedOrder) break;
  }
  if (!locatedOrder) return { processed: false, reason: 'order_not_found' };

  return sequelize.transaction(async (transaction) => {
    const order = await Order.findByPk(locatedOrder.id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!order) return { processed: false, reason: 'order_not_found' };

    if (order.status === 'paid' || order.payment_status === 'paid') {
      return {
        processed: false,
        reason: 'already_paid',
        duplicate: true,
        order_code: order.order_code,
      };
    }
    if (['cancelled', 'expired', 'failed', 'refunded'].includes(order.status)) {
      return { processed: false, reason: 'order_not_payable', order_code: order.order_code };
    }

    const orderAmount = Number(order.total_amount) || 0;
    if (amount !== orderAmount) {
      return { processed: false, reason: 'amount_mismatch', order_code: order.order_code };
    }

    if (transactionRef) {
      const existing = await Payment.findOne({
        where: { transaction_ref: transactionRef, status: 'success' },
        transaction,
      });
      if (existing) {
        return {
          processed: false,
          reason: 'duplicate_transaction',
          duplicate: true,
          order_code: order.order_code,
        };
      }
    }

    const sepayMetadata = {
      sepay: {
        id: payload.id ?? null,
        gateway: payload.gateway ?? null,
        transactionDate: payload.transactionDate ?? null,
        accountNumber: payload.accountNumber ?? null,
        code: payload.code ?? null,
        content: payload.content ?? null,
        transferType: payload.transferType ?? null,
        transferAmount: payload.transferAmount ?? null,
        referenceCode: payload.referenceCode ?? null,
      },
    };

    let payment = await Payment.findOne({
      where: { order_id: order.id, status: 'pending' },
      order: [['created_at', 'DESC']],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!payment) {
      payment = await Payment.create(
        {
          payment_code: await generateUniqueCode(Payment, 'payment_code', 'PAY', transaction),
          payment_type: 'order_payment',
          order_id: order.id,
          order_uuid: order.uuid,
          order_code: order.order_code,
          user_id: order.user_id,
          user_uuid: order.user_uuid,
          method: 'bank',
          provider: 'sepay',
          amount,
          currency: order.currency || 'VND',
          status: 'pending',
          transaction_ref: transactionRef,
          bank_code: env.payment.sepay.bankCode,
          bank_name: env.payment.sepay.bankName,
          account_number: normalizeAccountDigits(payload.accountNumber) || env.payment.sepay.bankAccount,
          account_name: env.payment.sepay.accountName,
          transfer_content: formatTransferContent(order.order_code),
          metadata: serializeJson(sepayMetadata),
        },
        { transaction },
      );
    } else {
      await payment.update(
        {
          provider: 'sepay',
          transaction_ref: transactionRef || payment.transaction_ref,
          metadata: serializeJson(sepayMetadata),
        },
        { transaction },
      );
    }

    await markOrderPaid(order, payment, transaction);

    const txDate = parseSePayTransactionDate(payload.transactionDate);
    if (txDate) {
      await payment.update({ paid_at: txDate }, { transaction });
    }

    return {
      processed: true,
      reason: 'paid',
      order_code: order.order_code,
      payment_code: payment.payment_code,
    };
  });
};

export const depositWallet = async (payload = {}, actor = null) => {
  ensureActor(actor);
  const amount = parseMoney(payload.amount ?? payload.total_amount ?? payload.value);
  if (amount <= 0) throw validationError('amount.required');

  const paymentCode = await generateUniqueCode(Payment, 'payment_code', 'PAY');
  const bank = getBankInfo(null, amount);
  bank.transfer_content = formatTransferContent(paymentCode);

  const payment = await Payment.create({
    payment_code: paymentCode,
    payment_type: 'wallet_deposit',
    order_id: null,
    order_uuid: null,
    order_code: null,
    user_id: actor.id,
    user_uuid: actor.uuid,
    method: 'bank',
    provider: normalizeString(payload.provider, 50) || 'bank_transfer',
    amount,
    currency: normalizeString(payload.currency, 10) || 'VND',
    status: 'pending',
    bank_code: bank.bank_code,
    bank_name: bank.bank_name,
    account_number: bank.account_number,
    account_name: bank.account_name,
    transfer_content: bank.transfer_content,
    metadata: serializeJson({ purpose: 'wallet_deposit', ...(parseJson(payload.metadata, {}) || {}) }),
  });

  return {
    payment: serializePayment(payment),
    bank,
  };
};

const buildWalletStats = async (walletId) => {
  const rows = await WalletTransaction.findAll({
    where: { wallet_id: walletId, status: 'success' },
    attributes: [
      'type',
      'direction',
      [fn('COUNT', col('id')), 'total'],
      [fn('SUM', col('amount')), 'amount'],
    ],
    group: ['type', 'direction'],
    raw: true,
  });

  const stats = {
    total: 0,
    credit: 0,
    debit: 0,
    total_credit: 0,
    total_debit: 0,
    deposit: 0,
    payment: 0,
    refund: 0,
    adjustment: 0,
    withdrawal: 0,
  };

  for (const row of rows) {
    const total = Number(row.total) || 0;
    const amount = Number(row.amount) || 0;
    const type = String(row.type || 'adjustment');
    const direction = String(row.direction || 'credit');

    stats.total += total;
    if (direction === 'debit') {
      stats.debit += total;
      stats.total_debit += amount;
    } else {
      stats.credit += total;
      stats.total_credit += amount;
    }
    if (Object.prototype.hasOwnProperty.call(stats, type)) stats[type] += total;
  }

  return stats;
};

export const getWallet = async (query = {}, actor = null) => {
  const targetUser = await getTargetUser(actor, query);
  const range = resolveRange(query, { defaultLimit: 20, maxLimit: MAX_LIMIT });
  const wallet = await getWalletForUser(targetUser.id);

  const [transactions, stats] = await Promise.all([
    WalletTransaction.findAndCountAll({
      where: { wallet_id: wallet.id },
      order: [['created_at', 'DESC'], ['id', 'DESC']],
      limit: range.limit,
      offset: range.offset,
    }),
    buildWalletStats(wallet.id),
  ]);

  return {
    wallet: serializeWallet(wallet),
    stats,
    transactions: transactions.rows.map(serializeWalletTransaction),
    pagination: buildRangePagination({
      page: range.page,
      limit: range.limit,
      total: Number(transactions.count) || 0,
      from: range.from,
      to: range.to,
    }),
  };
};

export const listWalletTransactions = async (query = {}, actor = null) => {
  const targetUser = await getTargetUser(actor, query);
  const range = resolveRange(query, { defaultLimit: 20, maxLimit: MAX_LIMIT });
  const wallet = await getWalletForUser(targetUser.id);
  const clauses = [{ wallet_id: wallet.id }];

  const types = parseList(query.type ?? query.transaction_type);
  if (types.length === 1) clauses.push({ type: types[0].toLowerCase() });
  else if (types.length > 1) clauses.push({ type: { [Op.in]: types.map((item) => item.toLowerCase()) } });

  const directions = parseList(query.direction);
  if (directions.length === 1) clauses.push({ direction: directions[0].toLowerCase() });
  else if (directions.length > 1) {
    clauses.push({ direction: { [Op.in]: directions.map((item) => item.toLowerCase()) } });
  }

  const dateClause = dateRangeClause(query);
  if (dateClause) clauses.push(dateClause);

  const where = { [Op.and]: clauses };
  const [result, stats] = await Promise.all([
    WalletTransaction.findAndCountAll({
      where,
      order: [['created_at', 'DESC'], ['id', 'DESC']],
      limit: range.limit,
      offset: range.offset,
    }),
    buildWalletStats(wallet.id),
  ]);

  return {
    wallet: serializeWallet(wallet),
    transactions: result.rows.map(serializeWalletTransaction),
    stats,
    pagination: buildRangePagination({
      page: range.page,
      limit: range.limit,
      total: Number(result.count) || 0,
      from: range.from,
      to: range.to,
    }),
  };
};

const normalizeProfilePayload = (payload = {}) => {
  const data = {};
  const fields = {
    company_name: ['company_name', 'companyName', 'name', 'company'],
    tax_code: ['tax_code', 'taxCode'],
    address: ['address'],
    email: ['email'],
    phone: ['phone', 'phone_number', 'phoneNumber'],
    bank_name: ['bank_name', 'bankName'],
    bank_account: ['bank_account', 'bankAccount', 'account_number', 'accountNumber'],
  };

  for (const [field, aliases] of Object.entries(fields)) {
    const alias = aliases.find((item) => payload[item] !== undefined);
    if (alias) data[field] = normalizeString(payload[alias], field === 'address' ? 500 : 255);
  }

  if (payload.is_default !== undefined || payload.isDefault !== undefined) {
    data.is_default = parseBoolean(payload.is_default ?? payload.isDefault);
  }
  if (payload.metadata !== undefined) data.metadata = serializeJson(payload.metadata);

  return data;
};

const applyDefaultProfile = async (profile, userId, transaction) => {
  if (!profile.is_default) return;
  await InvoiceProfile.update(
    { is_default: false },
    { where: { user_id: userId, id: { [Op.ne]: profile.id } }, transaction },
  );
};

export const getInvoiceProfiles = async (query = {}, actor = null) => {
  ensureActor(actor);
  const clauses = buildAccessClauses(actor, query);
  const where = clauses.length > 0 ? { [Op.and]: clauses } : {};

  const profiles = await InvoiceProfile.findAll({
    where,
    order: [['is_default', 'DESC'], ['created_at', 'DESC']],
  });

  return {
    profiles: profiles.map(serializeInvoiceProfile),
    total: profiles.length,
  };
};

export const updateInvoiceProfile = async (payload = {}, actor = null) => {
  ensureActor(actor);
  const identifier = payload.uuid
    ?? payload.invoice_profile_uuid
    ?? payload.invoiceProfileUuid
    ?? payload.profile_uuid
    ?? payload.profileUuid
    ?? payload.id
    ?? payload.invoice_profile_id
    ?? payload.invoiceProfileId
    ?? payload.profile_id
    ?? payload.profileId;

  const value = normalizeString(identifier, 255);
  if (!value) throw validationError('invoice_profile.identifier.required');

  const where = UUID_RE.test(value) ? { uuid: value } : { id: Number.parseInt(value, 10) };
  const profile = await InvoiceProfile.findOne({ where });
  if (!profile) throw notFound('invoice_profile.not.found');
  ensureRecordAccess(profile, actor);

  const data = normalizeProfilePayload(payload);
  if (Object.keys(data).length === 0) throw validationError('invoice_profile.update.empty');

  await sequelize.transaction(async (transaction) => {
    await profile.update(data, { transaction });
    if (data.is_default) await applyDefaultProfile(profile, profile.user_id, transaction);
  });

  return { profile: serializeInvoiceProfile(profile) };
};

export const createInvoice = async (payload = {}, actor = null) => {
  ensureActor(actor);
  const orderIdentifier = payload.order_code
    ?? payload.orderCode
    ?? payload.order_uuid
    ?? payload.orderUuid
    ?? payload.order_id
    ?? payload.orderId;
  let order = null;
  if (orderIdentifier) {
    order = await findOrder(orderIdentifier, actor);
  }

  const profileIdentifier = payload.invoice_profile_uuid
    ?? payload.invoiceProfileUuid
    ?? payload.profile_uuid
    ?? payload.profileUuid
    ?? payload.invoice_profile_id
    ?? payload.invoiceProfileId
    ?? payload.profile_id
    ?? payload.profileId;

  let profile = null;
  if (profileIdentifier) {
    const value = normalizeString(profileIdentifier, 255);
    const where = UUID_RE.test(value) ? { uuid: value } : { id: Number.parseInt(value, 10) };
    profile = await InvoiceProfile.findOne({ where });
    if (!profile) throw notFound('invoice_profile.not.found');
    ensureRecordAccess(profile, actor);
  }

  const profileData = normalizeProfilePayload(payload);
  const amount = order
    ? Number(order.total_amount) || 0
    : parseMoney(payload.amount ?? payload.total_amount ?? payload.totalAmount);
  const currency = order?.currency || normalizeString(payload.currency, 10) || 'VND';
  const invoiceCode = await generateUniqueCode(Invoice, 'invoice_code', 'INV');

  const result = await sequelize.transaction(async (transaction) => {
    if (!profile) {
      const defaultProfile = await InvoiceProfile.findOne({
        where: { user_id: actor.id, is_default: true },
        transaction,
      });
      const hasProfileData = Object.keys(profileData).length > 0;
      profile = defaultProfile && !hasProfileData
        ? defaultProfile
        : await InvoiceProfile.create(
          {
            user_id: actor.id,
            user_uuid: actor.uuid,
            company_name: profileData.company_name ?? null,
            tax_code: profileData.tax_code ?? null,
            address: profileData.address ?? null,
            email: profileData.email ?? null,
            phone: profileData.phone ?? null,
            bank_name: profileData.bank_name ?? null,
            bank_account: profileData.bank_account ?? null,
            is_default: profileData.is_default ?? false,
            metadata: profileData.metadata ?? null,
          },
          { transaction },
        );
    } else if (Object.keys(profileData).length > 0) {
      await profile.update(profileData, { transaction });
    }

    if (profile.is_default) await applyDefaultProfile(profile, profile.user_id, transaction);

    const invoice = await Invoice.create(
      {
        invoice_code: invoiceCode,
        order_id: order?.id ?? null,
        order_uuid: order?.uuid ?? null,
        order_code: order?.order_code ?? null,
        user_id: actor.id,
        user_uuid: actor.uuid,
        invoice_profile_id: profile.id,
        company_name: profile.company_name ?? profileData.company_name ?? null,
        tax_code: profile.tax_code ?? profileData.tax_code ?? null,
        address: profile.address ?? profileData.address ?? null,
        email: profile.email ?? profileData.email ?? null,
        phone: profile.phone ?? profileData.phone ?? null,
        amount,
        currency,
        status: order?.payment_status === 'paid' ? 'paid' : 'issued',
        issued_at: new Date(),
        metadata: serializeJson(payload.metadata),
      },
      { transaction },
    );

    if (order) {
      await order.update({ invoice_profile_id: profile.id }, { transaction });
    }

    return { invoice, profile };
  });

  return {
    invoice: serializeInvoice(result.invoice),
    profile: serializeInvoiceProfile(result.profile),
    order: serializeOrder(order),
  };
};

export const listInvoices = async (query = {}, actor = null) => {
  ensureActor(actor);
  const range = resolveRange(query, { defaultLimit: 20, maxLimit: MAX_LIMIT });
  const clauses = buildAccessClauses(actor, query);

  const statuses = parseList(query.status ?? query['status[]']);
  if (statuses.length === 1) clauses.push({ status: statuses[0].toLowerCase() });
  else if (statuses.length > 1) clauses.push({ status: { [Op.in]: statuses.map((item) => item.toLowerCase()) } });

  const keyword = normalizeString(query.keyword ?? query.search ?? query.q, 200);
  if (keyword) {
    const like = { [Op.like]: `%${keyword}%` };
    clauses.push({
      [Op.or]: [
        { invoice_code: like },
        { order_code: like },
        { company_name: like },
        { tax_code: like },
      ],
    });
  }

  const where = clauses.length > 0 ? { [Op.and]: clauses } : {};
  const result = await Invoice.findAndCountAll({
    where,
    order: [['created_at', 'DESC'], ['id', 'DESC']],
    limit: range.limit,
    offset: range.offset,
  });

  return {
    invoices: result.rows.map(serializeInvoice),
    pagination: buildRangePagination({
      page: range.page,
      limit: range.limit,
      total: Number(result.count) || 0,
      from: range.from,
      to: range.to,
    }),
  };
};

export {
  getOrderIdentifier,
  getPaymentIdentifier,
  serializeOrder,
  serializePayment,
  serializeWallet,
  serializeWalletTransaction,
  serializeInvoiceProfile,
  serializeInvoice,
};

export default {
  createOrder,
  listOrders,
  getOrder,
  listPayments,
  getPaymentStatus,
  payWithWallet,
  payWithBank,
  confirmPayment,
  verifySePayWebhookSignature,
  handleSePayWebhook,
  depositWallet,
  getWallet,
  listWalletTransactions,
  getInvoiceProfiles,
  updateInvoiceProfile,
  createInvoice,
  listInvoices,
};
