import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const Invitation = sequelize.define(
  'Invitation',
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
    template_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    template_type: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'html',
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    slug: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    meta_description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    thumbnail_url: {
      type: DataTypes.STRING(1000),
      allowNull: true,
    },
    html_content: {
      type: DataTypes.TEXT('long'),
      allowNull: true,
    },
    design_data: {
      type: DataTypes.TEXT('long'),
      allowNull: true,
    },
    image_data: {
      type: DataTypes.TEXT('long'),
      allowNull: true,
    },
    custom_field_data: {
      type: DataTypes.TEXT('long'),
      allowNull: true,
    },
    map_data: {
      type: DataTypes.TEXT('long'),
      allowNull: true,
    },
    date_field_data: {
      type: DataTypes.TEXT('long'),
      allowNull: true,
    },
    music_data: {
      type: DataTypes.TEXT('long'),
      allowNull: true,
    },
    music_url: {
      type: DataTypes.STRING(1000),
      allowNull: true,
    },
    music_autoplay: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    groom_name: {
      type: DataTypes.STRING(150),
      allowNull: true,
    },
    bride_name: {
      type: DataTypes.STRING(150),
      allowNull: true,
    },
    event_date: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    event_time: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    event_location: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    event_address: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    open_effect: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    fall_effect: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    fall_custom_icons: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    envelope_template: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    event_visibility: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    visibility: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'private',
    },
    wishes_password: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    rsvp_password: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    wishes_visibility: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    rsvp_visibility: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    gift_visibility: {
      type: DataTypes.STRING(30),
      allowNull: true,
      defaultValue: 'public',
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'draft',
    },
    is_premium: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    views_count: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
    },
    published_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    locked_by_user_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    locked_by_name: {
      type: DataTypes.STRING(200),
      allowNull: true,
    },
    lock_editor_id: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    locked_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    lock_expires_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    updated_by_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
  },
  {
    tableName: 'invitations',
    underscored: true,
    paranoid: true,
    deletedAt: 'deleted_at',
    indexes: [
      { unique: true, fields: ['uuid'] },
      { unique: true, fields: ['slug'] },
      { fields: ['user_id'] },
      { fields: ['user_uuid'] },
      { fields: ['template_id'] },
      { fields: ['status'] },
      { fields: ['visibility'] },
      { fields: ['is_premium'] },
      { fields: ['lock_expires_at'] },
      { fields: ['created_at'] },
      { fields: ['updated_at'] },
    ],
  },
);

Invitation.beforeValidate((invitation) => {
  if (invitation.title) invitation.title = String(invitation.title).trim();
  if (invitation.slug) invitation.slug = String(invitation.slug).trim().toLowerCase();
  if (invitation.status) {
    invitation.status = String(invitation.status).trim().toLowerCase() || 'draft';
  }
  if (invitation.visibility) {
    invitation.visibility =
      String(invitation.visibility).trim().toLowerCase() || 'private';
  }
  if (invitation.template_type) {
    invitation.template_type =
      String(invitation.template_type).trim().toLowerCase() || 'html';
  }
});

export default Invitation;
