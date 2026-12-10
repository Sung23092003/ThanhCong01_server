import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const normalizeDomain = (value) => {
  if (value === undefined || value === null) return null;
  const domain = String(value)
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');
  return domain || null;
};

const HomePage = sequelize.define(
  'HomePage',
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
      allowNull: true,
    },
    user_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    domain: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    html_content: {
      type: DataTypes.TEXT('long'),
      allowNull: true,
    },
    thumbnail_url: {
      type: DataTypes.STRING(1000),
      allowNull: true,
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'active',
    },
    is_system: {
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
    tableName: 'home_pages',
    underscored: true,
    timestamps: true,
    indexes: [
      { unique: true, fields: ['uuid'] },
      { unique: true, fields: ['domain'] },
      { fields: ['user_id'] },
      { fields: ['user_uuid'] },
      { fields: ['is_system'] },
      { fields: ['status'] },
      { fields: ['created_at'] },
    ],
  },
);

HomePage.beforeValidate((homePage) => {
  if (homePage.domain !== undefined) {
    homePage.domain = normalizeDomain(homePage.domain);
  }
  if (homePage.title !== undefined && homePage.title !== null) {
    homePage.title = String(homePage.title).trim() || null;
  }
  if (homePage.status !== undefined && homePage.status !== null) {
    homePage.status = String(homePage.status).trim().toLowerCase() || 'active';
  }
  if (homePage.metadata && typeof homePage.metadata === 'object') {
    homePage.metadata = JSON.stringify(homePage.metadata);
  }
});

export { normalizeDomain };
export default HomePage;
