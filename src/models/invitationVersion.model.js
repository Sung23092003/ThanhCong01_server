import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const InvitationVersion = sequelize.define(
  'InvitationVersion',
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    invitation_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    version_number: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    slug: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    snapshot: {
      type: DataTypes.TEXT('long'),
      allowNull: false,
    },
    note: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    created_by_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
  },
  {
    tableName: 'invitation_versions',
    underscored: true,
    timestamps: true,
    indexes: [
      { unique: true, fields: ['invitation_id', 'version_number'] },
      { fields: ['invitation_id'] },
      { fields: ['created_at'] },
    ],
  },
);

export default InvitationVersion;
