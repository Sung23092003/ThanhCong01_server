import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { randomSuffix } from '../utils/crypto.js';

const INVOICE_STATUSES = ['issued', 'paid', 'cancelled'];

const normalizeInvoiceStatus = (value) => {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (INVOICE_STATUSES.includes(normalized)) return normalized;
  if (['success', 'completed'].includes(normalized)) return 'paid';
  if (['canceled', 'void'].includes(normalized)) return 'cancelled';
  return 'issued';
};

const toAmount = (value, fallback = 0) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return fallback;
  return Math.round(parsed * 100) / 100;
};

const Invoice = sequelize.define(
  'Invoice',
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
    invoice_code: {
      type: DataTypes.STRING(100),
      allowNull: false,
      unique: true,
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
    invoice_profile_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    company_name: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    tax_code: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    address: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    email: {
      type: DataTypes.STRING(191),
      allowNull: true,
    },
    phone: {
      type: DataTypes.STRING(30),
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
      defaultValue: 'issued',
    },
    issued_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    metadata: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: 'invoices',
    underscored: true,
    timestamps: true,
    indexes: [
      { unique: true, fields: ['uuid'] },
      { unique: true, fields: ['invoice_code'] },
      { fields: ['order_id'] },
      { fields: ['order_uuid'] },
      { fields: ['order_code'] },
      { fields: ['user_id'] },
      { fields: ['user_uuid'] },
      { fields: ['invoice_profile_id'] },
      { fields: ['status'] },
      { fields: ['created_at'] },
    ],
  },
);

Invoice.beforeValidate((invoice) => {
  if (!invoice.invoice_code) {
    invoice.invoice_code = `INV${Date.now()}${randomSuffix(6).toUpperCase()}`;
  }
  if (invoice.invoice_code) {
    invoice.invoice_code = String(invoice.invoice_code).trim().toUpperCase();
  }
  if (invoice.status !== undefined) invoice.status = normalizeInvoiceStatus(invoice.status);
  if (invoice.currency !== undefined && invoice.currency !== null) {
    invoice.currency = String(invoice.currency).trim().toUpperCase() || 'VND';
  }
  if (invoice.amount !== undefined) invoice.amount = toAmount(invoice.amount);
  for (const field of ['company_name', 'tax_code', 'address', 'email', 'phone']) {
    if (invoice[field] !== undefined && invoice[field] !== null) {
      invoice[field] = String(invoice[field]).trim() || null;
    }
  }
  if (invoice.metadata && typeof invoice.metadata === 'object') {
    invoice.metadata = JSON.stringify(invoice.metadata);
  }
});

export { INVOICE_STATUSES, normalizeInvoiceStatus };
export default Invoice;
