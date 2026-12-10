import sequelize from '../config/database.js';
import User from './user.model.js';
import Role from './role.model.js';
import Permission from './permission.model.js';
import PermissionGroup from './permissionGroup.model.js';
import UserRole from './userRole.model.js';
import RolePermission from './rolePermission.model.js';
import Wallet from './wallet.model.js';
import RefreshToken from './refreshToken.model.js';
import PasswordResetToken from './passwordResetToken.model.js';
import Category from './category.model.js';
import Template from './template.model.js';
import TemplateFavorite from './templateFavorite.model.js';
import Invitation from './invitation.model.js';
import InvitationVersion from './invitationVersion.model.js';
import InvitationGuestList from './invitationGuestList.model.js';
import MediaFile from './mediaFile.model.js';
import Wish from './wish.model.js';
import Rsvp from './rsvp.model.js';
import Guest from './guest.model.js';
import Order from './order.model.js';
import Payment from './payment.model.js';
import WalletTransaction from './walletTransaction.model.js';
import InvoiceProfile from './invoiceProfile.model.js';
import Invoice from './invoice.model.js';
import HomePage from './homePage.model.js';
import SystemSetting from './systemSetting.model.js';
import Announcement from './announcement.model.js';

User.belongsToMany(Role, {
  through: UserRole,
  foreignKey: 'user_id',
  otherKey: 'role_id',
  as: 'roles',
  onDelete: 'CASCADE',
});

Role.belongsToMany(User, {
  through: UserRole,
  foreignKey: 'role_id',
  otherKey: 'user_id',
  as: 'users',
  onDelete: 'CASCADE',
});

Role.belongsToMany(Permission, {
  through: RolePermission,
  foreignKey: 'role_id',
  otherKey: 'permission_id',
  as: 'permissions',
  onDelete: 'CASCADE',
});

Permission.belongsToMany(Role, {
  through: RolePermission,
  foreignKey: 'permission_id',
  otherKey: 'role_id',
  as: 'roles',
  onDelete: 'CASCADE',
});

User.hasOne(Wallet, {
  foreignKey: 'user_id',
  as: 'wallet',
  onDelete: 'CASCADE',
});

Wallet.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user',
});

User.hasMany(RefreshToken, {
  foreignKey: 'user_id',
  as: 'refreshTokens',
  onDelete: 'CASCADE',
});

RefreshToken.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user',
});

User.hasMany(PasswordResetToken, {
  foreignKey: 'user_id',
  as: 'passwordResetTokens',
  onDelete: 'CASCADE',
});

PasswordResetToken.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user',
});

Category.hasMany(Template, {
  foreignKey: 'category_id',
  as: 'templates',
  onDelete: 'SET NULL',
});

Template.belongsTo(Category, {
  foreignKey: 'category_id',
  as: 'category',
});

User.hasMany(TemplateFavorite, {
  foreignKey: 'user_id',
  as: 'templateFavorites',
  onDelete: 'CASCADE',
});

TemplateFavorite.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user',
});

Template.hasMany(TemplateFavorite, {
  foreignKey: 'template_id',
  as: 'favorites',
  onDelete: 'CASCADE',
});

TemplateFavorite.belongsTo(Template, {
  foreignKey: 'template_id',
  as: 'template',
});

User.hasMany(Invitation, {
  foreignKey: 'user_id',
  as: 'invitations',
  onDelete: 'SET NULL',
});

Invitation.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user',
});

Template.hasMany(Invitation, {
  foreignKey: 'template_id',
  as: 'invitations',
  onDelete: 'SET NULL',
});

Invitation.belongsTo(Template, {
  foreignKey: 'template_id',
  as: 'template',
});

Invitation.hasMany(InvitationVersion, {
  foreignKey: 'invitation_id',
  as: 'versions',
  onDelete: 'CASCADE',
});

InvitationVersion.belongsTo(Invitation, {
  foreignKey: 'invitation_id',
  as: 'invitation',
});

Invitation.hasMany(Wish, {
  foreignKey: 'invitation_id',
  as: 'wishes',
  onDelete: 'CASCADE',
});

Wish.belongsTo(Invitation, {
  foreignKey: 'invitation_id',
  as: 'invitation',
});

Invitation.hasMany(Rsvp, {
  foreignKey: 'invitation_id',
  as: 'rsvps',
  onDelete: 'CASCADE',
});

Rsvp.belongsTo(Invitation, {
  foreignKey: 'invitation_id',
  as: 'invitation',
});

Invitation.hasMany(Guest, {
  foreignKey: 'invitation_id',
  as: 'guests',
  onDelete: 'CASCADE',
});

Guest.belongsTo(Invitation, {
  foreignKey: 'invitation_id',
  as: 'invitation',
});

Invitation.hasMany(InvitationGuestList, {
  foreignKey: 'invitation_id',
  as: 'guestLists',
  onDelete: 'CASCADE',
});

InvitationGuestList.belongsTo(Invitation, {
  foreignKey: 'invitation_id',
  as: 'invitation',
});

User.hasMany(InvitationGuestList, {
  foreignKey: 'user_id',
  as: 'guestLists',
  onDelete: 'SET NULL',
});

InvitationGuestList.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user',
});

User.hasMany(Order, {
  foreignKey: 'user_id',
  as: 'orders',
  onDelete: 'CASCADE',
});

Order.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user',
});

Template.hasMany(Order, {
  foreignKey: 'template_id',
  as: 'orders',
  onDelete: 'SET NULL',
});

Order.belongsTo(Template, {
  foreignKey: 'template_id',
  as: 'template',
});

Invitation.hasMany(Order, {
  foreignKey: 'invitation_id',
  as: 'orders',
  onDelete: 'SET NULL',
});

Order.belongsTo(Invitation, {
  foreignKey: 'invitation_id',
  as: 'invitation',
});

Order.hasMany(Payment, {
  foreignKey: 'order_id',
  as: 'payments',
  onDelete: 'CASCADE',
});

Payment.belongsTo(Order, {
  foreignKey: 'order_id',
  as: 'order',
});

User.hasMany(Payment, {
  foreignKey: 'user_id',
  as: 'payments',
  onDelete: 'CASCADE',
});

Payment.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user',
});

Wallet.hasMany(WalletTransaction, {
  foreignKey: 'wallet_id',
  as: 'transactions',
  onDelete: 'CASCADE',
});

WalletTransaction.belongsTo(Wallet, {
  foreignKey: 'wallet_id',
  as: 'wallet',
});

User.hasMany(WalletTransaction, {
  foreignKey: 'user_id',
  as: 'walletTransactions',
  onDelete: 'CASCADE',
});

WalletTransaction.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user',
});

User.hasMany(InvoiceProfile, {
  foreignKey: 'user_id',
  as: 'invoiceProfiles',
  onDelete: 'CASCADE',
});

InvoiceProfile.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user',
});

Order.belongsTo(InvoiceProfile, {
  foreignKey: 'invoice_profile_id',
  as: 'invoice_profile',
});

InvoiceProfile.hasMany(Order, {
  foreignKey: 'invoice_profile_id',
  as: 'orders',
  onDelete: 'SET NULL',
});

User.hasMany(Invoice, {
  foreignKey: 'user_id',
  as: 'invoices',
  onDelete: 'CASCADE',
});

Invoice.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user',
});

Order.hasMany(Invoice, {
  foreignKey: 'order_id',
  as: 'invoices',
  onDelete: 'SET NULL',
});

Invoice.belongsTo(Order, {
  foreignKey: 'order_id',
  as: 'order',
});

InvoiceProfile.hasMany(Invoice, {
  foreignKey: 'invoice_profile_id',
  as: 'invoices',
  onDelete: 'SET NULL',
});

Invoice.belongsTo(InvoiceProfile, {
  foreignKey: 'invoice_profile_id',
  as: 'profile',
});

User.hasMany(HomePage, {
  foreignKey: 'user_id',
  as: 'homePages',
  onDelete: 'SET NULL',
});

HomePage.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user',
});

const db = {
  sequelize,
  User,
  Role,
  Permission,
  PermissionGroup,
  UserRole,
  RolePermission,
  Wallet,
  RefreshToken,
  PasswordResetToken,
  Category,
  Template,
  TemplateFavorite,
  Invitation,
  InvitationVersion,
  InvitationGuestList,
  MediaFile,
  Wish,
  Rsvp,
  Guest,
  Order,
  Payment,
  WalletTransaction,
  InvoiceProfile,
  Invoice,
  HomePage,
  SystemSetting,
  Announcement,
};

export {
  sequelize,
  User,
  Role,
  Permission,
  PermissionGroup,
  UserRole,
  RolePermission,
  Wallet,
  RefreshToken,
  PasswordResetToken,
  Category,
  Template,
  TemplateFavorite,
  Invitation,
  InvitationVersion,
  InvitationGuestList,
  MediaFile,
  Wish,
  Rsvp,
  Guest,
  Order,
  Payment,
  WalletTransaction,
  InvoiceProfile,
  Invoice,
  HomePage,
  SystemSetting,
  Announcement,
};

export default db;
