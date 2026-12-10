import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const GUEST_LIST_STATUSES = ['active', 'disabled'];

const InvitationGuestList = sequelize.define(
  'InvitationGuestList',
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
    user_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    user_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    name: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    slug: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    // Token ngẫu nhiên (không dùng id tăng dần) — dự phòng cho sharing sau này.
    share_token: {
      type: DataTypes.STRING(64),
      allowNull: true,
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'active',
    },
  },
  {
    tableName: 'invitation_guest_lists',
    underscored: true,
    timestamps: true,
    paranoid: true,
    deletedAt: 'deleted_at',
    indexes: [
      { unique: true, fields: ['uuid'] },
      { fields: ['invitation_id'] },
      { fields: ['invitation_uuid'] },
      { fields: ['user_id'] },
      { fields: ['user_uuid'] },
      { fields: ['slug'] },
      { fields: ['invitation_id', 'slug'] },
      { fields: ['status'] },
      { fields: ['created_at'] },
    ],
  },
);

InvitationGuestList.beforeValidate((row) => {
  if (row.name !== undefined) row.name = String(row.name || '').trim().slice(0, 255);
  if (row.slug !== undefined) row.slug = String(row.slug || '').trim().toLowerCase().slice(0, 255);
  if (row.status !== undefined) {
    const s = String(row.status || '').trim().toLowerCase();
    row.status = GUEST_LIST_STATUSES.includes(s) ? s : 'active';
  }
});

export { GUEST_LIST_STATUSES };
export default InvitationGuestList;
