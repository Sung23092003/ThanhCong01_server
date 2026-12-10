import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const Wish = sequelize.define(
  'Wish',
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
    invitation_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    invitation_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    guest_name: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: 'Khách',
    },
    phone: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    email: {
      type: DataTypes.STRING(191),
      allowNull: true,
    },
    message: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: 'wishes',
    underscored: true,
    timestamps: true,
    indexes: [
      { unique: true, fields: ['uuid'] },
      { fields: ['invitation_id'] },
      { fields: ['invitation_uuid'] },
      { fields: ['created_at'] },
    ],
  },
);

Wish.beforeValidate((wish) => {
  if (wish.guest_name !== undefined) {
    const name = String(wish.guest_name || '').trim();
    wish.guest_name = name.slice(0, 255) || 'Khách';
  }
  if (wish.message !== undefined && wish.message !== null) {
    wish.message = String(wish.message).trim();
  }
  if (wish.phone !== undefined && wish.phone !== null) {
    wish.phone = String(wish.phone).trim() || null;
  }
  if (wish.email !== undefined && wish.email !== null) {
    wish.email = String(wish.email).trim() || null;
  }
});

export default Wish;
