import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const GUEST_STATUSES = ['invited', 'pending', 'attending', 'declined'];

const normalizeStatus = (value) => {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (GUEST_STATUSES.includes(normalized)) return normalized;
  if (['yes', 'true', '1', 'confirmed', 'confirm', 'going'].includes(normalized)) {
    return 'attending';
  }
  if (['no', 'false', '0', 'not_attending', 'not-attending', 'absent'].includes(normalized)) {
    return 'declined';
  }
  if (!normalized) return 'invited';
  return 'pending';
};

const Guest = sequelize.define(
  'Guest',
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
    },
    phone: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    email: {
      type: DataTypes.STRING(191),
      allowNull: true,
    },
    address: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    group_name: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    side: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    category: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    number_of_guests: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 1,
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'invited',
    },
    event_types: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    table_number: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    seat_number: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    note: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    is_vip: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    created_by_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
  },
  {
    tableName: 'guests',
    underscored: true,
    timestamps: true,
    indexes: [
      { unique: true, fields: ['uuid'] },
      { fields: ['invitation_id'] },
      { fields: ['invitation_uuid'] },
      { fields: ['phone'] },
      { fields: ['status'] },
      { fields: ['group_name'] },
      { fields: ['created_at'] },
    ],
  },
);

Guest.beforeValidate((guest) => {
  if (guest.guest_name !== undefined) {
    guest.guest_name = String(guest.guest_name || '').trim().slice(0, 255);
  }
  if (guest.phone !== undefined && guest.phone !== null) {
    guest.phone = String(guest.phone).trim() || null;
  }
  if (guest.email !== undefined && guest.email !== null) {
    guest.email = String(guest.email).trim() || null;
  }
  if (guest.address !== undefined && guest.address !== null) {
    guest.address = String(guest.address).trim() || null;
  }
  if (guest.group_name !== undefined && guest.group_name !== null) {
    guest.group_name = String(guest.group_name).trim() || null;
  }
  if (guest.side !== undefined && guest.side !== null) {
    guest.side = String(guest.side).trim() || null;
  }
  if (guest.category !== undefined && guest.category !== null) {
    guest.category = String(guest.category).trim() || null;
  }
  if (guest.table_number !== undefined && guest.table_number !== null) {
    guest.table_number = String(guest.table_number).trim() || null;
  }
  if (guest.seat_number !== undefined && guest.seat_number !== null) {
    guest.seat_number = String(guest.seat_number).trim() || null;
  }
  if (guest.note !== undefined && guest.note !== null) {
    guest.note = String(guest.note).trim() || null;
  }
  if (guest.status !== undefined) {
    guest.status = normalizeStatus(guest.status);
  }
  if (guest.number_of_guests !== undefined) {
    const count = Number.parseInt(guest.number_of_guests, 10);
    guest.number_of_guests = Number.isFinite(count) && count >= 0
      ? Math.min(count, 10000)
      : 1;
  }
});

export { GUEST_STATUSES, normalizeStatus };
export default Guest;
