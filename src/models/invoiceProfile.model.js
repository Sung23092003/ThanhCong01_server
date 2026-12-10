import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const InvoiceProfile = sequelize.define(
  'InvoiceProfile',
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
    user_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    user_uuid: {
      type: DataTypes.UUID,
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
    bank_name: {
      type: DataTypes.STRING(150),
      allowNull: true,
    },
    bank_account: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    is_default: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    metadata: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: 'invoice_profiles',
    underscored: true,
    timestamps: true,
    indexes: [
      { unique: true, fields: ['uuid'] },
      { fields: ['user_id'] },
      { fields: ['user_uuid'] },
      { fields: ['tax_code'] },
      { fields: ['is_default'] },
      { fields: ['created_at'] },
    ],
  },
);

InvoiceProfile.beforeValidate((profile) => {
  for (const field of ['company_name', 'tax_code', 'address', 'email', 'phone', 'bank_name', 'bank_account']) {
    if (profile[field] !== undefined && profile[field] !== null) {
      profile[field] = String(profile[field]).trim() || null;
    }
  }
  if (profile.metadata && typeof profile.metadata === 'object') {
    profile.metadata = JSON.stringify(profile.metadata);
  }
});

export default InvoiceProfile;
