import { DEFAULT_FEATURES } from '../constants/permissions.js';

const deepMerge = (base, override) => {
  if (Array.isArray(base) || Array.isArray(override)) {
    return override === undefined ? base : override;
  }
  if (typeof base !== 'object' || base === null) return override ?? base;
  if (typeof override !== 'object' || override === null) return override ?? base;

  const result = { ...base };
  for (const [key, value] of Object.entries(override)) {
    result[key] = deepMerge(base[key], value);
  }
  return result;
};

export const normalizeRoles = (roles = []) =>
  (Array.isArray(roles) ? roles : [])
    .map((role) => {
      if (!role) return null;
      if (typeof role === 'string') {
        return { uuid: null, name: role, slug: role.trim() };
      }
      return {
        uuid: role.uuid,
        name: role.name,
        slug: String(role.slug || '').trim(),
        description: role.description,
      };
    })
    .filter((role) => role && role.slug);

export const getRoleSlugs = (roles = []) => normalizeRoles(roles).map((role) => role.slug);

// Hạn mức bộ nhớ theo role (bytes).
// admin, wedding_collaborator: 10 GB | online_card_management, tester: 2 GB | còn lại: 100 MB.
export const resolveMaxStorage = (roles = []) => {
  const slugs = getRoleSlugs(roles);
  const GB = 1024 * 1024 * 1024;
  const MB = 1024 * 1024;
  if (slugs.some((s) => s === 'admin' || s === 'wedding_collaborator')) {
    return 10 * GB;
  }
  if (slugs.some((s) => s === 'online_card_management' || s === 'tester')) {
    return 2 * GB;
  }
  return 100 * MB;
};

export const getRolePermissions = (roles = []) => {
  const result = new Set();
  for (const role of roles || []) {
    const permissions = role?.permissions;
    if (!Array.isArray(permissions)) continue;
    for (const permission of permissions) {
      const slug = typeof permission === 'string' ? permission : permission?.slug;
      if (slug) result.add(String(slug).trim());
    }
  }
  return Array.from(result);
};

export const getUserTypes = (roles = []) => {
  const normalizedRoles = normalizeRoles(roles);
  return {
    list: normalizedRoles.map((role) => role.slug),
    details: normalizedRoles,
  };
};

export const serializeUser = (user, options = {}) => {
  const plain = typeof user?.get === 'function' ? user.get({ plain: true }) : { ...user };
  delete plain.password_hash;
  delete plain.deleted_at;

  const roles = normalizeRoles(plain.roles || options.roles || []);
  const rolePermissions = getRolePermissions(plain.roles || options.roles || []);
  const userTypes = getUserTypes(plain.roles || options.roles || []);
  const features = deepMerge(DEFAULT_FEATURES, plain.features || {});

  const data = {
    id: plain.id,
    uuid: plain.uuid,
    user_name: plain.user_name,
    email: plain.email,
    phone_number: plain.phone_number,
    first_name: plain.first_name,
    last_name: plain.last_name,
    full_name: plain.full_name || [plain.first_name, plain.last_name].filter(Boolean).join(' '),
    avatar_url: plain.avatar_url,
    is_active: Boolean(plain.is_active),
    is_verified: Boolean(plain.is_verified),
    parent_uuid: plain.parent_uuid,
    provider: plain.provider,
    last_login_at: plain.last_login_at,
    created_at: plain.created_at,
    updated_at: plain.updated_at,
    roles,
    user_types: userTypes,
    features,
  };

  if (options.includeDeleted) data.deleted_at = plain.deleted_at;

  return data;
};

export const serializeAuthPayload = (user, tokens, options = {}) => {
  const roles = normalizeRoles(user.roles || []);
  const rolePermissions = getRolePermissions(user.roles || []);
  const userTypes = getUserTypes(user.roles || []);

  return {
    code: 200,
    status: true,
    msg: options.msg || 'success',
    Authorization: `Bearer ${tokens.accessToken}`,
    access_token: tokens.accessToken,
    data: serializeUser(user),
    roles,
    role_permissions: rolePermissions,
    user_types: userTypes,
  };
};

export const serializeProfile = (user, options = {}) => {
  const roles = normalizeRoles(user.roles || []);
  const rolePermissions = getRolePermissions(user.roles || []);
  const userTypes = getUserTypes(user.roles || []);
  const features = deepMerge(DEFAULT_FEATURES, user.features || {});
  const data = serializeUser(user);
  const roleMaxStorage = resolveMaxStorage(roles);
  // Hạn mức theo role là nguồn sự thật cho tổng dung lượng.
  const effectiveMaxTotal = roleMaxStorage;
  // Dung lượng đã dùng do caller tính động từ MediaFile (nếu có) thay cho
  // bộ đếm tĩnh trong features.
  const hasUsedSizeOverride =
    options.usedSize !== undefined && Number.isFinite(Number(options.usedSize));
  const usedSize = hasUsedSizeOverride
    ? Number(options.usedSize)
    : (features.limits?.used_size ?? 0);
  const effectiveFeatures = hasUsedSizeOverride
    ? { ...features, limits: { ...(features.limits || {}), used_size: usedSize } }
    : features;

  return {
    code: 200,
    status: true,
    msg: 'success',
    data,
    wallet: user.wallet
      ? {
          balance: Number(user.wallet.balance || 0),
          frozen_balance: Number(user.wallet.frozen_balance || 0),
          currency: user.wallet.currency || 'VND',
        }
      : { balance: 0, frozen_balance: 0, currency: 'VND' },
    roles,
    role_permissions: rolePermissions,
    user_types: userTypes,
    features: effectiveFeatures,
    max_storage: roleMaxStorage,
    max_file_size: features.limits?.max_file_size ?? DEFAULT_FEATURES.limits.max_file_size,
    max_total_size: effectiveMaxTotal,
    used_size: usedSize,
  };
};

export default {
  serializeUser,
  serializeAuthPayload,
  serializeProfile,
  normalizeRoles,
  getRoleSlugs,
  getRolePermissions,
  getUserTypes,
};
