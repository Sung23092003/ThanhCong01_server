import User from '../models/user.model.js';
import Role from '../models/role.model.js';
import Permission from '../models/permission.model.js';
import Wallet from '../models/wallet.model.js';
import { verifyAccessToken } from '../utils/jwt.js';
import { getAccessTokenFromRequest } from '../utils/cookies.js';
import { forbidden, unauthorized } from '../utils/errors.js';
import { getRolePermissions, getRoleSlugs } from '../utils/serializers.js';

const userIncludes = [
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

export const loadUserWithRoles = async (uuid, options = {}) =>
  User.findOne({
    where: { uuid },
    include: userIncludes,
    ...options,
  });

export const authenticate = async (req, res, next) => {
  try {
    const token = getAccessTokenFromRequest(req);
    if (!token) throw unauthorized('token.not.found');

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw unauthorized('invalid.token');
    }

    if (payload.type && payload.type !== 'access') {
      throw unauthorized('invalid.token');
    }

    const user = await loadUserWithRoles(payload.uuid || payload.sub);
    if (!user) throw unauthorized('invalid.token');
    if (!user.is_active) throw forbidden('user.inactive');

    req.user = user;
    req.auth = payload;
    req.roles = getRoleSlugs(user.roles);
    req.permissions = getRolePermissions(user.roles);
    return next();
  } catch (error) {
    return next(error);
  }
};

export const optionalAuth = async (req, res, next) => {
  const token = getAccessTokenFromRequest(req);
  if (!token) return next();

  try {
    const payload = verifyAccessToken(token);
    const user = await loadUserWithRoles(payload.uuid || payload.sub);
    if (user && user.is_active) {
      req.user = user;
      req.auth = payload;
      req.roles = getRoleSlugs(user.roles);
      req.permissions = getRolePermissions(user.roles);
    }
  } catch {
    // optional auth: ignore invalid tokens
  }
  return next();
};

export const requireRole = (...requiredRoles) => (req, res, next) => {
  const roles = Array.isArray(req.roles) ? req.roles : [];
  const allowed = requiredRoles.flat().filter(Boolean);
  if (allowed.length === 0) return next();
  if (roles.some((role) => allowed.includes(role))) return next();
  return next(forbidden('forbidden'));
};

export const requirePermission = (...requiredPermissions) => (req, res, next) => {
  const permissions = Array.isArray(req.permissions) ? req.permissions : [];
  const allowed = requiredPermissions.flat().filter(Boolean);
  if (allowed.length === 0) return next();
  if (permissions.includes('*')) return next();
  if (allowed.some((permission) => permissions.includes(permission))) return next();
  return next(forbidden('forbidden'));
};

export const requireAnyPermission = requirePermission;

export const requireAdmin = (req, res, next) => {
  const roles = Array.isArray(req.roles) ? req.roles : [];
  if (roles.includes('admin')) return next();
  return next(forbidden('forbidden'));
};

export { userIncludes };
