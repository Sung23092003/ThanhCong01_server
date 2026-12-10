import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const Category = sequelize.define(
  'Category',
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
    name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    slug: {
      type: DataTypes.STRING(150),
      allowNull: false,
      unique: true,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    icon: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    display_order: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
  },
  {
    tableName: 'categories',
    underscored: true,
    paranoid: true,
    deletedAt: 'deleted_at',
    indexes: [
      { unique: true, fields: ['uuid'] },
      { unique: true, fields: ['slug'] },
      { fields: ['is_active'] },
      { fields: ['display_order'] },
    ],
  },
);

Category.beforeValidate((category) => {
  if (category.name) category.name = String(category.name).trim();
  if (category.slug) category.slug = String(category.slug).trim().toLowerCase();
});

export default Category;
