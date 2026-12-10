import { DataTypes } from 'sequelize';
import bcrypt from 'bcryptjs';
import sequelize from '../config/database.js';
import env from '../config/env.js';
import { DEFAULT_FEATURES } from '../constants/permissions.js';

const User = sequelize.define(
  'User',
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
    user_name: {
      type: DataTypes.STRING(100),
      allowNull: false,
      unique: true,
    },
    email: {
      type: DataTypes.STRING(191),
      allowNull: false,
      unique: true,
      validate: { isEmail: true },
    },
    phone_number: {
      type: DataTypes.STRING(30),
      allowNull: true,
      unique: true,
    },
    password_hash: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    first_name: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    last_name: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    full_name: {
      type: DataTypes.STRING(200),
      allowNull: true,
    },
    avatar_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    is_verified: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    parent_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    provider: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'local',
    },
    provider_id: {
      type: DataTypes.STRING(191),
      allowNull: true,
    },
    features: {
      type: DataTypes.JSON,
      allowNull: true,
    },
    settings: {
      type: DataTypes.JSON,
      allowNull: true,
    },
    last_login_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: 'users',
    underscored: true,
    paranoid: true,
    deletedAt: 'deleted_at',
    defaultScope: {
      attributes: { exclude: ['password_hash'] },
    },
    scopes: {
      withPassword: {
        attributes: { include: ['password_hash'] },
      },
    },
    indexes: [
      { unique: true, fields: ['uuid'] },
      { unique: true, fields: ['user_name'] },
      { unique: true, fields: ['email'] },
      { fields: ['phone_number'] },
      { fields: ['parent_uuid'] },
      { fields: ['is_active'] },
    ],
  },
);

User.beforeValidate((user) => {
  if (user.email) user.email = String(user.email).trim().toLowerCase();
  if (user.user_name) user.user_name = String(user.user_name).trim();
  if (user.first_name) user.first_name = String(user.first_name).trim();
  if (user.last_name) user.last_name = String(user.last_name).trim();

  const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ').trim();
  if (fullName) user.full_name = fullName;
  else if (!user.full_name && user.user_name) user.full_name = user.user_name;

  if (!user.features) user.features = DEFAULT_FEATURES;
});

User.prototype.comparePassword = function comparePassword(plainPassword) {
  if (!this.password_hash) return false;
  return bcrypt.compare(String(plainPassword), this.password_hash);
};

User.prototype.setPassword = async function setPassword(plainPassword) {
  this.password_hash = await bcrypt.hash(String(plainPassword), env.security.bcryptRounds);
  return this.password_hash;
};

User.prototype.toSafeJSON = function toSafeJSON() {
  const values = { ...this.get({ plain: true }) };
  delete values.password_hash;
  delete values.deleted_at;
  return values;
};

export default User;
