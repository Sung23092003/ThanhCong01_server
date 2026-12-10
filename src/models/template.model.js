import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const Template = sequelize.define(
  'Template',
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
    category_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    name: {
      type: DataTypes.STRING(200),
      allowNull: false,
    },
    slug: {
      type: DataTypes.STRING(200),
      allowNull: false,
      unique: true,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    thumbnail_url: {
      type: DataTypes.STRING(1000),
      allowNull: true,
    },
    preview_url: {
      type: DataTypes.STRING(1000),
      allowNull: true,
    },
    template_type: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'html',
    },
    html_template: {
      type: DataTypes.TEXT('long'),
      allowNull: true,
    },
    design_data: {
      type: DataTypes.TEXT('long'),
      allowNull: true,
    },
    price: {
      type: DataTypes.DECIMAL(18, 2),
      allowNull: false,
      defaultValue: 0,
    },
    is_premium: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    is_editable: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    is_featured: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'active',
    },
    tags: {
      type: DataTypes.TEXT,
      allowNull: false,
      defaultValue: '[]',
    },
    usage_count: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
    },
    created_by_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    updated_by_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
  },
  {
    tableName: 'templates',
    underscored: true,
    paranoid: true,
    deletedAt: 'deleted_at',
    indexes: [
      { unique: true, fields: ['uuid'] },
      { unique: true, fields: ['slug'] },
      { fields: ['category_id'] },
      { fields: ['is_active'] },
      { fields: ['is_premium'] },
      { fields: ['is_featured'] },
      { fields: ['status'] },
      { fields: ['usage_count'] },
    ],
  },
);

Template.beforeValidate((template) => {
  if (template.name) template.name = String(template.name).trim();
  if (template.slug) template.slug = String(template.slug).trim().toLowerCase();
  if (template.template_type) {
    template.template_type = String(template.template_type).trim().toLowerCase() || 'html';
  }
});

export default Template;
