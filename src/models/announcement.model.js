import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const Announcement = sequelize.define(
  'Announcement',
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT('long'),
      allowNull: true,
    },
    image: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    // 'once'   -> người dùng tắt 1 lần là không bao giờ thấy lại
    // 'always' -> hiện lại mỗi lần đăng nhập (đã tắt trong phiên thì thôi)
    display_mode: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'once',
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    created_by: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
  },
  {
    tableName: 'announcements',
    underscored: true,
    timestamps: true,
  },
);

export default Announcement;
