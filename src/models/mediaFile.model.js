import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const MediaFile = sequelize.define(
  'MediaFile',
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    file_key: {
      type: DataTypes.STRING(1000),
      allowNull: false,
      unique: true,
    },
    name: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    original_name: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    folder: {
      type: DataTypes.STRING(500),
      allowNull: false,
      defaultValue: 'wedding',
    },
    ext: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },
    mime_type: {
      type: DataTypes.STRING(120),
      allowNull: true,
    },
    size: {
      type: DataTypes.BIGINT,
      allowNull: true,
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'pending',
    },
    upload_token: {
      type: DataTypes.STRING(100),
      allowNull: true,
      unique: true,
    },
    upload_expires_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    uploaded_by_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    uploaded_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: 'media_files',
    underscored: true,
    timestamps: true,
    indexes: [
      { unique: true, fields: ['file_key'] },
      { unique: true, fields: ['upload_token'] },
      { fields: ['folder'] },
      { fields: ['status'] },
      { fields: ['uploaded_by_uuid'] },
      { fields: ['created_at'] },
    ],
  },
);

MediaFile.beforeValidate((file) => {
  if (file.file_key) file.file_key = String(file.file_key).replace(/\\/g, '/');
  if (file.folder) file.folder = String(file.folder).replace(/\\/g, '/');
});

export default MediaFile;
