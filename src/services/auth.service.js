import { Op } from 'sequelize';
import bcrypt from 'bcryptjs';
import sequelize from '../config/database.js';
import env from '../config/env.js';
import User from '../models/user.model.js';
import Role from '../models/role.model.js';
import Permission from '../models/permission.model.js';
import Wallet from '../models/wallet.model.js';
import RefreshToken from '../models/refreshToken.model.js';
import PasswordResetToken from '../models/passwordResetToken.model.js';
import { ROLES, DEFAULT_FEATURES } from '../constants/permissions.js';
import { conflict, forbidden, notFound, unauthorized, validationError } from '../utils/errors.js';
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  getTokenExpiry,
} from '../utils/jwt.js';
import { randomSuffix, randomToken } from '../utils/crypto.js';
import {
  normalizeEmail,
  normalizeUserName,
  userNameFromEmail,
  validatePasswordStrength,
} from '../utils/password.js';
import {
  getRolePermissions,
  getRoleSlugs,
  serializeAuthPayload,
  serializeProfile,
  serializeUser,
} from '../utils/serializers.js';
import { loadUserWithRoles } from '../middlewares/auth.js';
import { getUserStorageUsedBytes } from './media.service.js';

const roleIncludes = [
  {
    model: Role,
    as: 'roles',
    through: { attributes: [] },
    include: [
      {
        model: Permission,
        as: 'permissions',
        through: { attributes: [] },
      },
    ],
  },
  { model: Wallet, as: 'wallet' },
];

const findRoleBySlug = (slug) =>
  Role.findOne({
    where: { slug },
    include: [
      {
        model: Permission,
        as: 'permissions',
        through: { attributes: [] },
      },
    ],
  });

const ensureRole = async (slug) => {
  const role = await findRoleBySlug(slug);
  if (!role) throw notFound(`role.not.found:${slug}`);
  return role;
};

const ensureUserNameAvailable = async (baseUserName, transaction) => {
  const base = normalizeUserName(baseUserName) || 'user';
  let candidate = base;
  let counter = 0;

  // Tối đa 20 lần thử, sau đó gắn random suffix.
  while (counter < 20) {
    const exists = await User.count({
      where: { user_name: candidate },
      paranoid: false,
      transaction,
    });
    if (!exists) return candidate;
    counter += 1;
    candidate = `${base}_${counter}`;
  }

  return `${base}_${randomSuffix(6)}`;
};

const issueTokens = async (user, req = null, options = {}) => {
  const roleSlugs = getRoleSlugs(user.roles || []);
  const accessToken = signAccessToken(user, roleSlugs);
  const jti = randomToken(16);
  const refreshToken = signRefreshToken(user, jti);
  const refreshHash = hashToken(refreshToken);
  const expiresAt = getTokenExpiry(refreshToken) || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  await RefreshToken.create({
    user_id: user.id,
    token_hash: refreshHash,
    expires_at: expiresAt,
    user_agent: req?.headers?.['user-agent']?.slice(0, 500) || null,
    ip_address: req?.ip || req?.socket?.remoteAddress || null,
  });

  if (options.revokePreviousTokenHash) {
    await RefreshToken.update(
      { revoked_at: new Date(), replaced_by_hash: refreshHash },
      { where: { token_hash: options.revokePreviousTokenHash } },
    );
  }

  return { accessToken, refreshToken, refreshHash };
};

const reloadAuthUser = async (userId) =>
  User.findByPk(userId, { include: roleIncludes });

const buildUserData = async (user) => {
  const roles = getRoleSlugs(user.roles || []);
  return {
    roles,
    rolePermissions: getRolePermissions(user.roles || []),
    serialized: serializeUser(user),
  };
};

export const register = async (payload, req = null) => {
  const email = normalizeEmail(payload.email);
  const password = String(payload.password || '');
  const strength = validatePasswordStrength(password);

  if (!strength.valid) {
    throw validationError(strength.message, [{ field: 'password', message: strength.message }]);
  }

  const existing = await User.findOne({
    where: { email },
    paranoid: false,
  });
  if (existing) throw conflict('already.exists', email);

  const totalUsers = await User.count({ paranoid: false });
  const shouldBeAdmin = env.seed.firstUserIsAdmin && totalUsers === 0;

  const requestedUserName = payload.user_name || payload.username;
  const baseUserName = requestedUserName
    ? normalizeUserName(requestedUserName)
    : userNameFromEmail(email);

  const roleSlug = shouldBeAdmin ? ROLES.ADMIN : ROLES.USER;
  const role = await ensureRole(roleSlug);

  const result = await sequelize.transaction(async (transaction) => {
    const userName = await ensureUserNameAvailable(baseUserName, transaction);

    const user = User.build({
      user_name: userName,
      email,
      phone_number: payload.phone_number || null,
      first_name: payload.first_name || null,
      last_name: payload.last_name || null,
      full_name: payload.full_name || null,
      avatar_url: payload.avatar_url || null,
      is_active: true,
      is_verified: false,
      parent_uuid: payload.parent_uuid || null,
      provider: 'local',
      features: shouldBeAdmin
        ? {
            ...DEFAULT_FEATURES,
            features: Object.fromEntries(
              Object.keys(DEFAULT_FEATURES.features).map((key) => [key, true]),
            ),
          }
        : DEFAULT_FEATURES,
    });

    await user.setPassword(password);
    await user.save({ transaction });

    await user.addRole(role, { transaction });
    await Wallet.create({ user_id: user.id }, { transaction });

    return user;
  });

  const fullUser = await reloadAuthUser(result.id);
  const tokens = await issueTokens(fullUser, req);
  return { user: fullUser, tokens };
};

export const login = async (payload, req = null) => {
  const identifier = String(payload.user_name || payload.email || payload.username || '').trim();
  const password = String(payload.password || '');

  if (!identifier || !password) {
    throw unauthorized('invalid.username.or.password');
  }

  const user = await User.scope('withPassword').findOne({
    where: {
      [Op.or]: [{ user_name: identifier }, { email: identifier.toLowerCase() }],
    },
  });

  if (!user) throw unauthorized('invalid.username.or.password');

  const isMatch = await user.comparePassword(password);
  if (!isMatch) throw unauthorized('invalid.username.or.password');

  if (!user.is_active) throw forbidden('user.inactive');

  await user.update({ last_login_at: new Date() });

  const fullUser = await reloadAuthUser(user.id);
  const tokens = await issueTokens(fullUser, req);
  return { user: fullUser, tokens };
};

export const loginSocial = async (payload, req = null) => {
  const provider = String(payload.provider || 'google').toLowerCase();
  if (provider !== 'google') {
    throw validationError('provider.not.supported', [{ field: 'provider', message: 'provider.not.supported' }]);
  }

  const credential =
    payload.credential || payload.id_token || payload.token || payload.google_token;

  if (!credential) {
    throw validationError('credential.required', [{ field: 'credential', message: 'credential.required' }]);
  }

  const response = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`,
  );

  if (!response.ok) throw unauthorized('invalid.social.token');

  const googleUser = await response.json();
  if (!googleUser?.email) throw unauthorized('invalid.social.token');
  if (env.google.clientId && googleUser.aud && googleUser.aud !== env.google.clientId) {
    throw unauthorized('invalid.social.token');
  }

  const email = normalizeEmail(googleUser.email);
  let user = await User.findOne({ where: { email }, paranoid: false });

  if (!user) {
    const totalUsers = await User.count({ paranoid: false });
    const shouldBeAdmin = env.seed.firstUserIsAdmin && totalUsers === 0;
    const role = await ensureRole(shouldBeAdmin ? ROLES.ADMIN : ROLES.USER);
    const baseUserName = userNameFromEmail(email);

    user = await sequelize.transaction(async (transaction) => {
      const userName = await ensureUserNameAvailable(baseUserName, transaction);
      const created = User.build({
        user_name: userName,
        email,
        first_name: googleUser.given_name || null,
        last_name: googleUser.family_name || null,
        full_name: googleUser.name || null,
        avatar_url: googleUser.picture || null,
        is_active: true,
        is_verified: true,
        provider,
        provider_id: googleUser.sub || null,
        features: shouldBeAdmin
          ? {
              ...DEFAULT_FEATURES,
              features: Object.fromEntries(
                Object.keys(DEFAULT_FEATURES.features).map((key) => [key, true]),
              ),
            }
          : DEFAULT_FEATURES,
      });

      created.password_hash = await bcrypt.hash(randomToken(32), env.security.bcryptRounds);
      await created.save({ transaction });
      await created.addRole(role, { transaction });
      await Wallet.create({ user_id: created.id }, { transaction });
      return created;
    });
  } else {
    if (!user.is_active) throw forbidden('user.inactive');
    await user.update({
      last_login_at: new Date(),
      provider,
      provider_id: googleUser.sub || user.provider_id,
      avatar_url: user.avatar_url || googleUser.picture || null,
    });
  }

  const fullUser = await reloadAuthUser(user.id);
  const tokens = await issueTokens(fullUser, req);
  return { user: fullUser, tokens };
};

export const refresh = async (refreshToken, req = null) => {
  if (!refreshToken) throw unauthorized('token.not.found');

  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    throw unauthorized('invalid.token');
  }

  if (payload.type && payload.type !== 'refresh') throw unauthorized('invalid.token');

  const tokenHash = hashToken(refreshToken);
  const stored = await RefreshToken.findOne({ where: { token_hash: tokenHash } });

  if (!stored) throw unauthorized('invalid.token');
  if (stored.revoked_at) throw unauthorized('token.revoked');
  if (new Date(stored.expires_at).getTime() <= Date.now()) throw unauthorized('token.expired');

  const user = await reloadAuthUser(stored.user_id);
  if (!user) throw unauthorized('invalid.token');
  if (!user.is_active) throw forbidden('user.inactive');

  const tokens = await issueTokens(user, req, { revokePreviousTokenHash: tokenHash });
  return { user, tokens };
};

export const logout = async (refreshToken) => {
  if (refreshToken) {
    await RefreshToken.update(
      { revoked_at: new Date() },
      { where: { token_hash: hashToken(refreshToken), revoked_at: null } },
    );
  }
};

export const revokeAllUserTokens = async (userId) => {
  await RefreshToken.update(
    { revoked_at: new Date() },
    { where: { user_id: userId, revoked_at: null } },
  );
};

export const getProfile = async (uuid) => {
  const user = await loadUserWithRoles(uuid);
  if (!user) throw notFound('user.not.found');
  const usedSize = await getUserStorageUsedBytes(user.uuid);
  return serializeProfile(user, { usedSize });
};

export const updateProfile = async (uuid, payload) => {
  const user = await User.findOne({ where: { uuid } });
  if (!user) throw notFound('user.not.found');

  const nextEmail = payload.email !== undefined ? normalizeEmail(payload.email) : undefined;
  const nextPhone = payload.phone_number !== undefined ? String(payload.phone_number || '').trim() : undefined;

  if (nextEmail && nextEmail !== user.email) {
    const emailExists = await User.findOne({
      where: { email: nextEmail, uuid: { [Op.ne]: uuid } },
      paranoid: false,
    });
    if (emailExists) throw conflict('already.exists', nextEmail);
  }

  if (nextPhone && nextPhone !== user.phone_number) {
    const phoneExists = await User.findOne({
      where: { phone_number: nextPhone, uuid: { [Op.ne]: uuid } },
      paranoid: false,
    });
    if (phoneExists) throw conflict('already.exists', nextPhone);
  }

  const allowFields = [
    'user_name',
    'first_name',
    'last_name',
    'full_name',
    'email',
    'phone_number',
    'avatar_url',
  ];

  const updateData = {};
  for (const field of allowFields) {
    if (payload[field] !== undefined) updateData[field] = payload[field];
  }

  if (nextEmail !== undefined) updateData.email = nextEmail;
  if (nextPhone !== undefined) updateData.phone_number = nextPhone || null;

  if (updateData.user_name) {
    updateData.user_name = normalizeUserName(updateData.user_name);
    const userNameExists = await User.findOne({
      where: { user_name: updateData.user_name, uuid: { [Op.ne]: uuid } },
      paranoid: false,
    });
    if (userNameExists) throw conflict('already.exists', updateData.user_name);
  }

  await user.update(updateData);
  const fullUser = await loadUserWithRoles(uuid);
  const usedSize = await getUserStorageUsedBytes(fullUser.uuid);
  return serializeProfile(fullUser, { usedSize });
};

export const changePassword = async (uuid, payload) => {
  const oldPassword = String(payload.old_password || payload.current_password || '');
  const newPassword = String(payload.new_password || payload.password || '');
  const confirmPassword = String(payload.re_new_password || payload.confirm_password || newPassword);

  if (!oldPassword || !newPassword) {
    throw validationError('password.required', [
      { field: 'old_password', message: 'password.required' },
    ]);
  }

  if (newPassword !== confirmPassword) {
    throw validationError('password.mismatch', [
      { field: 're_new_password', message: 'password.mismatch' },
    ]);
  }

  if (oldPassword === newPassword) {
    throw validationError('password.must.differ', [
      { field: 'new_password', message: 'password.must.differ' },
    ]);
  }

  const strength = validatePasswordStrength(newPassword);
  if (!strength.valid) {
    throw validationError(strength.message, [{ field: 'new_password', message: strength.message }]);
  }

  const user = await User.scope('withPassword').findOne({ where: { uuid } });
  if (!user) throw notFound('user.not.found');

  const isMatch = await user.comparePassword(oldPassword);
  if (!isMatch) throw validationError('current.password.invalid', [{ field: 'old_password', message: 'current.password.invalid' }]);

  await user.setPassword(newPassword);
  await user.save();
  await revokeAllUserTokens(user.id);

  return { message: 'password.changed' };
};

export const requestPasswordReset = async (email) => {
  const normalizedEmail = normalizeEmail(email);
  const user = await User.findOne({ where: { email: normalizedEmail } });

  // Luôn trả về thành công để tránh dò email tồn tại.
  if (!user) {
    return {
      message: 'reset.email.sent',
      ...(env.passwordReset.exposeToken ? { reset_token: null } : {}),
    };
  }

  const token = randomToken(48);
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + env.passwordReset.expiresMinutes * 60 * 1000);

  await PasswordResetToken.create({
    user_id: user.id,
    token_hash: tokenHash,
    expires_at: expiresAt,
  });

  // TODO: tích hợp email provider (SMTP/SES) tại đây.
  if (env.nodeEnv !== 'production') {
    console.log(`[password-reset] ${user.email}: ${token}`);
  }

  return {
    message: 'reset.email.sent',
    ...(env.passwordReset.exposeToken
      ? {
          reset_token: token,
          reset_url: `${env.frontendUrl}/reset-password?token=${token}`,
          expires_at: expiresAt.toISOString(),
        }
      : {}),
  };
};

export const resetPassword = async (token, password) => {
  const tokenHash = hashToken(token || '');
  const resetToken = await PasswordResetToken.findOne({ where: { token_hash: tokenHash } });

  if (!resetToken || resetToken.used_at) throw unauthorized('reset.token.invalid');
  if (new Date(resetToken.expires_at).getTime() <= Date.now()) throw unauthorized('reset.token.expired');

  const strength = validatePasswordStrength(password);
  if (!strength.valid) {
    throw validationError(strength.message, [{ field: 'password', message: strength.message }]);
  }

  const user = await User.scope('withPassword').findByPk(resetToken.user_id);
  if (!user) throw notFound('user.not.found');

  await user.setPassword(password);
  await user.save();
  await resetToken.update({ used_at: new Date() });
  await revokeAllUserTokens(user.id);

  return { message: 'password.reset.success' };
};

export const authPayload = (user, tokens, msg = 'success') =>
  serializeAuthPayload(user, tokens, { msg });

export default {
  register,
  login,
  loginSocial,
  refresh,
  logout,
  getProfile,
  updateProfile,
  changePassword,
  requestPasswordReset,
  resetPassword,
  revokeAllUserTokens,
  authPayload,
  buildUserData,
};
