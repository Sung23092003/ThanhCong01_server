import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { randomSuffix } from '../utils/crypto.js';

const PAYMENT_RECORD_STATUSES = [
  'pending',
  'success',
  'failed',
  'cancelled',
  'refunded',
];

const normalizePaymentRecordStatus = (value) => {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (PAYMENT_RECORD_STATUSES.includes(normalized)) return normalized;
  if (['paid', 'completed', 'complete'].includes(normalized)) return 'success';
  if (['canceled', 'void'].includes(normalized)) return 'cancelled';
  return 'pending';
};

const toAmount = (value, fallback = 0) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return fallback;
  return Math.round(parsed * 100) / 100;
};

const Payment = sequelize.define(
  'Payment',
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
      unique: true,
    },
    payment_code: {
      type: DataTypes.STRING(100),
      allowNull: false,
      unique: true,
    },
    payment_type: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'order_payment',
    },
    order_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    order_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    order_code: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    user_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    user_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    method: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'bank',
    },
    provider: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    amount: {
      type: DataTypes.DECIMAL(18, 2),
      allowNull: false,
      defaultValue: 0,
    },
    currency: {
      type: DataTypes.STRING(10),
      allowNull: false,
      defaultValue: 'VND',
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'pending',
    },
    transaction_ref: {
      type: DataTypes.STRING(191),
      allowNull: true,
    },
    bank_code: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    bank_name: {
      type: DataTypes.STRING(150),
      allowNull: true,
    },
    account_number: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    account_name: {
      type: DataTypes.STRING(150),
      allowNull: true,
    },
    transfer_content: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    paid_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    metadata: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: 'payments',
    underscored: true,
    timestamps: true,
    indexes: [
      { unique: true, fields: ['uuid'] },
      { unique: true, fields: ['payment_code'] },
      { fields: ['order_id'] },
      { fields: ['order_uuid'] },
      { fields: ['order_code'] },
      { fields: ['user_id'] },
      { fields: ['user_uuid'] },
      { fields: ['payment_type'] },
      { fields: ['method'] },
      { fields: ['status'] },
      { fields: ['created_at'] },
    ],
  },
);

Payment.beforeValidate((payment) => {
  if (!payment.payment_code) {
    payment.payment_code = `PAY${Date.now()}${randomSuffix(6).toUpperCase()}`;
  }
  if (payment.payment_code) {
    payment.payment_code = String(payment.payment_code).trim().toUpperCase();
  }
  if (payment.payment_type) {
    payment.payment_type = String(payment.payment_type).trim().toLowerCase() || 'order_payment';
  }
  if (payment.method) {
    payment.method = String(payment.method).trim().toLowerCase() || 'bank';
  }
  if (payment.status !== undefined) {
    payment.status = normalizePaymentRecordStatus(payment.status);
  }
  if (payment.currency !== undefined && payment.currency !== null) {
    payment.currency = String(payment.currency).trim().toUpperCase() || 'VND';
  }
  if (payment.amount !== undefined) payment.amount = toAmount(payment.amount);
  if (payment.metadata && typeof payment.metadata === 'object') {
    payment.metadata = JSON.stringify(payment.metadata);
  }
});

export { PAYMENT_RECORD_STATUSES, normalizePaymentRecordStatus };
export default Payment;
