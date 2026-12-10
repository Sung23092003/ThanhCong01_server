import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const RSVP_STATUSES = ['attending', 'declined', 'pending'];

const normalizeStatus = (value) => {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (RSVP_STATUSES.includes(normalized)) return normalized;
  if (['yes', 'true', '1', 'attend', 'going'].includes(normalized)) return 'attending';
  if (['no', 'false', '0', 'not_attending', 'not-attending'].includes(normalized)) {
    return 'declined';
  }
  return 'pending';
};

const Rsvp = sequelize.define(
  'Rsvp',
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
    number_of_guests: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 1,
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'pending',
    },
    event_types: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    message: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: 'rsvps',
    underscored: true,
    timestamps: true,
    indexes: [
      { unique: true, fields: ['uuid'] },
      { fields: ['invitation_id'] },
      { fields: ['invitation_uuid'] },
      { fields: ['status'] },
      { fields: ['created_at'] },
    ],
  },
);

Rsvp.beforeValidate((rsvp) => {
  if (rsvp.guest_name !== undefined) {
    const name = String(rsvp.guest_name || '').trim();
    rsvp.guest_name = name.slice(0, 255) || 'Khách';
  }
  if (rsvp.status !== undefined) {
    rsvp.status = normalizeStatus(rsvp.status);
  }
  if (rsvp.number_of_guests !== undefined) {
    const count = Number.parseInt(rsvp.number_of_guests, 10);
    rsvp.number_of_guests = Number.isFinite(count) && count >= 0 ? count : 1;
  }
  if (rsvp.phone !== undefined && rsvp.phone !== null) {
    rsvp.phone = String(rsvp.phone).trim() || null;
  }
  if (rsvp.email !== undefined && rsvp.email !== null) {
    rsvp.email = String(rsvp.email).trim() || null;
  }
  if (rsvp.message !== undefined && rsvp.message !== null) {
    rsvp.message = String(rsvp.message).trim();
  }
});

export { RSVP_STATUSES, normalizeStatus };
export default Rsvp;
