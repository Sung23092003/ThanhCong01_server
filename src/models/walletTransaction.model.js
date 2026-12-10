import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const WALLET_TRANSACTION_TYPES = [
  'deposit',
  'payment',
  'refund',
  'adjustment',
  'withdrawal',
];

const normalizeTransactionType = (value) => {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (WALLET_TRANSACTION_TYPES.includes(normalized)) return normalized;
  if (['topup', 'top_up', 'credit'].includes(normalized)) return 'deposit';
  if (['purchase', 'spend', 'debit'].includes(normalized)) return 'payment';
  return 'adjustment';
};

const toAmount = (value, fallback = 0) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return fallback;
  return Math.round(parsed * 100) / 100;
};

const WalletTransaction = sequelize.define(
  'WalletTransaction',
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
    wallet_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    user_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    user_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    type: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'adjustment',
    },
    direction: {
      type: DataTypes.STRING(10),
      allowNull: false,
      defaultValue: 'credit',
    },
    amount: {
      type: DataTypes.DECIMAL(18, 2),
      allowNull: false,
      defaultValue: 0,
    },
    balance_before: {
      type: DataTypes.DECIMAL(18, 2),
      allowNull: false,
      defaultValue: 0,
    },
    balance_after: {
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
      defaultValue: 'success',
    },
    reference_type: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    reference_id: {
      type: DataTypes.STRING(191),
      allowNull: true,
    },
    reference_code: {
      type: DataTypes.STRING(191),
      allowNull: true,
    },
    description: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    metadata: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: 'wallet_transactions',
    underscored: true,
    timestamps: true,
    indexes: [
      { unique: true, fields: ['uuid'] },
      { fields: ['wallet_id'] },
      { fields: ['user_id'] },
      { fields: ['user_uuid'] },
      { fields: ['type'] },
      { fields: ['direction'] },
      { fields: ['status'] },
      { fields: ['reference_type'] },
      { fields: ['reference_id'] },
      { fields: ['created_at'] },
    ],
  },
);

WalletTransaction.beforeValidate((transaction) => {
  if (transaction.type !== undefined) {
    transaction.type = normalizeTransactionType(transaction.type);
  }
  if (transaction.direction !== undefined) {
    const direction = String(transaction.direction).trim().toLowerCase();
    transaction.direction = ['debit', 'credit'].includes(direction) ? direction : 'credit';
  }
  for (const field of ['amount', 'balance_before', 'balance_after']) {
    if (transaction[field] !== undefined) transaction[field] = toAmount(transaction[field]);
  }
  if (transaction.currency !== undefined && transaction.currency !== null) {
    transaction.currency = String(transaction.currency).trim().toUpperCase() || 'VND';
  }
  if (transaction.metadata && typeof transaction.metadata === 'object') {
    transaction.metadata = JSON.stringify(transaction.metadata);
  }
});

export { WALLET_TRANSACTION_TYPES, normalizeTransactionType };
export default WalletTransaction;
