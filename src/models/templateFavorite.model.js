import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const TemplateFavorite = sequelize.define(
  'TemplateFavorite',
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    template_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
  },
  {
    tableName: 'template_favorites',
    underscored: true,
    indexes: [
      { unique: true, fields: ['user_id', 'template_id'] },
      { fields: ['template_id'] },
    ],
  },
);

export default TemplateFavorite;
