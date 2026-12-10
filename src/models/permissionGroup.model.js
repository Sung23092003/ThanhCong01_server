import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const PermissionGroup = sequelize.define('PermissionGroup', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  uuid: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, allowNull: false, unique: true },
  name: { type: DataTypes.STRING(120), allowNull: false },
  slug: { type: DataTypes.STRING(80), allowNull: false, unique: true },
}, { tableName: 'permission_groups', underscored: true, indexes: [{ unique: true, fields: ['slug'] }] });

export default PermissionGroup;
