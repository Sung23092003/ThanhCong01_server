import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { randomSuffix } from '../utils/crypto.js';

const ORDER_STATUSES = ['pending', 'paid', 'cancelled', 'expired', 'failed', 'refunded'];
const PAYMENT_STATUSES = ['unpaid', 'paid', 'failed', 'refunded'];

const normalizeOrderStatus = (value) => {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (ORDER_STATUSES.includes(normalized)) return normalized;
  if (['success', 'completed', 'complete'].includes(normalized)) return 'paid';
  if (['canceled', 'void'].includes(normalized)) return 'cancelled';
  return 'pending';
};

const normalizePaymentStatus = (value) => {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (PAYMENT_STATUSES.includes(normalized)) return normalized;
  if (['success', 'completed', 'complete'].includes(normalized)) return 'paid';
  if (['canceled', 'void'].includes(normalized)) return 'failed';
  return 'unpaid';
};

const toAmount = (value, fallback = 0) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return fallback;
  return Math.round(parsed * 100) / 100;
};

const Order = sequelize.define(
  'Order',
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
    order_code: {
      type: DataTypes.STRING(100),
      allowNull: false,
      unique: true,
    },
    user_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    user_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    order_type: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: 'template',
    },
    template_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    invitation_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    invoice_profile_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    quantity: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 1,
    },
    unit_price: {
      type: DataTypes.DECIMAL(18, 2),
      allowNull: false,
      defaultValue: 0,
    },
    subtotal: {
      type: DataTypes.DECIMAL(18, 2),
      allowNull: false,
      defaultValue: 0,
    },
    discount: {
      type: DataTypes.DECIMAL(18, 2),
      allowNull: false,
      defaultValue: 0,
    },
    total_amount: {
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
    payment_status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'unpaid',
    },
    payment_method: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    paid_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    metadata: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: 'orders',
    underscored: true,
    timestamps: true,
    indexes: [
      { unique: true, fields: ['uuid'] },
      { unique: true, fields: ['order_code'] },
      { fields: ['user_id'] },
      { fields: ['user_uuid'] },
      { fields: ['order_type'] },
      { fields: ['template_id'] },
      { fields: ['invitation_id'] },
      { fields: ['status'] },
      { fields: ['payment_status'] },
      { fields: ['created_at'] },
    ],
  },
);

Order.beforeValidate((order) => {
  if (!order.order_code) {
    order.order_code = `ORD${Date.now()}${randomSuffix(6).toUpperCase()}`;
  }
  if (order.order_code) order.order_code = String(order.order_code).trim().toUpperCase();
  if (order.order_type) {
    order.order_type = String(order.order_type).trim().toLowerCase() || 'template';
  }
  if (order.status !== undefined) order.status = normalizeOrderStatus(order.status);
  if (order.payment_status !== undefined) {
    order.payment_status = normalizePaymentStatus(order.payment_status);
  }
  if (order.title !== undefined && order.title !== null) {
    order.title = String(order.title).trim() || null;
  }
  if (order.currency !== undefined && order.currency !== null) {
    order.currency = String(order.currency).trim().toUpperCase() || 'VND';
  }
  if (order.quantity !== undefined) {
    const quantity = Number.parseInt(order.quantity, 10);
    order.quantity = Number.isFinite(quantity) && quantity > 0 ? quantity : 1;
  }
  for (const field of ['unit_price', 'subtotal', 'discount', 'total_amount']) {
    if (order[field] !== undefined) order[field] = toAmount(order[field]);
  }
  if (order.metadata && typeof order.metadata === 'object') {
    order.metadata = JSON.stringify(order.metadata);
  }
});

export { ORDER_STATUSES, PAYMENT_STATUSES, normalizeOrderStatus, normalizePaymentStatus };
export default Order;
