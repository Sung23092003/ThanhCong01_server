import { Op } from 'sequelize';
import sequelize from '../config/database.js';
import User from '../models/user.model.js';
import Role from '../models/role.model.js';
import Permission from '../models/permission.model.js';
import PermissionGroup from '../models/permissionGroup.model.js';
import Wallet from '../models/wallet.model.js';
import { PERMISSIONS, ROLES, DEFAULT_FEATURES } from '../constants/permissions.js';
import { badRequest, conflict, forbidden, notFound, validationError } from '../utils/errors.js';
import {
  normalizeEmail,
  normalizeUserName,
  userNameFromEmail,
  validatePasswordStrength,
} from '../utils/password.js';
import { randomSuffix } from '../utils/crypto.js';
import { buildPagination, getLimit, getPage, toOffset } from '../utils/pagination.js';
import { getRolePermissions, getRoleSlugs, serializeUser } from '../utils/serializers.js';
import { revokeAllUserTokens } from './auth.service.js';

const roleInclude = {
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
};

const userIncludes = [roleInclude, { model: Wallet, as: 'wallet' }];

const SORTABLE_FIELDS = new Set([
  'id',
  'uuid',
  'user_name',
  'email',
  'phone_number',
  'full_name',
  'is_active',
  'is_verified',
  'last_login_at',
  'created_at',
  'updated_at',
]);

const findByIdentifier = async (identifier, options = {}) => {
  const value = String(identifier || '').trim();
  const where = /^\d+$/.test(value) ? { id: Number(value) } : { uuid: value };
  return User.findOne({
    where,
    include: userIncludes,
    ...options,
  });
};

const ensureUserName = async (baseValue, excludeUuid = null, transaction = null) => {
  const base = normalizeUserName(baseValue) || 'user';
  let candidate = base;
  let counter = 0;

  while (counter < 20) {
    const where = { user_name: candidate };
    if (excludeUuid) where.uuid = { [Op.ne]: excludeUuid };
    const exists = await User.count({ where, paranoid: false, transaction });
    if (!exists) return candidate;
    counter += 1;
    candidate = `${base}_${counter}`;
  }

  return `${base}_${randomSuffix(6)}`;
};

const resolveRoles = async (payload, transaction = null) => {
  const requestedSlugs = []
    .concat(payload.roles || [])
    .concat(payload.role_slugs || [])
    .map((role) => (typeof role === 'string' ? role : role?.slug))
    .filter(Boolean)
    .map((slug) => String(slug).trim());

  const requestedIds = []
    .concat(payload.role_ids || [])
    .map((id) => Number(id))
    .filter((id) => Number.isFinite(id));

  let roles = [];

  if (requestedSlugs.length > 0) {
    roles = await Role.findAll({ where: { slug: { [Op.in]: requestedSlugs } }, transaction });
  } else if (requestedIds.length > 0) {
    roles = await Role.findAll({ where: { id: { [Op.in]: requestedIds } }, transaction });
  }

  if (roles.length === 0) {
    const defaultRole = await Role.findOne({ where: { slug: ROLES.USER }, transaction });
    if (defaultRole) roles = [defaultRole];
  }

  return roles;
};

const assertEmailAndPhoneAvailable = async (payload, excludeUuid = null) => {
  const email = payload.email !== undefined ? normalizeEmail(payload.email) : undefined;
  const phone = payload.phone_number !== undefined ? String(payload.phone_number || '').trim() : undefined;

  if (email) {
    const where = { email };
    if (excludeUuid) where.uuid = { [Op.ne]: excludeUuid };
    const existing = await User.findOne({ where, paranoid: false });
    if (existing) throw conflict('already.exists', email);
  }

  if (phone) {
    const where = { phone_number: phone };
    if (excludeUuid) where.uuid = { [Op.ne]: excludeUuid };
    const existing = await User.findOne({ where, paranoid: false });
    if (existing) throw conflict('already.exists', phone);
  }
};

export const listUsers = async (query = {}) => {
  const page = getPage(query.page, 1);
  const limit = getLimit(query.limit ?? query.per_page, 10, 200);
  const offset = toOffset(page, limit);

  const search = String(query.search || query.keyword || query.q || '').trim();
  const roleSlug = String(query.role || query.role_slug || '').trim();
  const status = String(query.status || '').trim().toLowerCase();
  const includeDeleted = ['true', '1', 'yes'].includes(String(query.include_deleted || '').toLowerCase());

  const where = {};

  if (includeDeleted && ['true', '1', 'yes'].includes(String(query.deleted_only || '').toLowerCase())) {
    where.deleted_at = { [Op.ne]: null };
  }

  if (search) {
    const like = `%${search}%`;
    where[Op.or] = [
      { user_name: { [Op.like]: like } },
      { email: { [Op.like]: like } },
      { phone_number: { [Op.like]: like } },
      { first_name: { [Op.like]: like } },
      { last_name: { [Op.like]: like } },
      { full_name: { [Op.like]: like } },
      { uuid: { [Op.like]: like } },
    ];
  }

  if (status) {
    if (['active', '1', 'true', 'enabled'].includes(status)) where.is_active = true;
    else if (['inactive', 'locked', 'blocked', '0', 'false', 'disabled'].includes(status)) where.is_active = false;
    else if (['verified', 'is_verified'].includes(status)) where.is_verified = true;
    else if (['unverified', 'not_verified'].includes(status)) where.is_verified = false;
  }

  if (query.is_active !== undefined) {
    where.is_active = ['true', '1', 'yes'].includes(String(query.is_active).toLowerCase());
  }

  if (query.is_verified !== undefined) {
    where.is_verified = ['true', '1', 'yes'].includes(String(query.is_verified).toLowerCase());
  }

  if (query.parent_uuid) {
    where.parent_uuid = String(query.parent_uuid);
  }

  if (query.from || query.to) {
    where.created_at = {};
    if (query.from) where.created_at[Op.gte] = new Date(query.from);
    if (query.to) where.created_at[Op.lte] = new Date(query.to);
  }

  const sortBy = SORTABLE_FIELDS.has(String(query.sort_by || '').trim())
    ? String(query.sort_by).trim()
    : 'created_at';
  const sortDir = String(query.sort_dir || query.order || 'DESC').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  const include = userIncludes.map((item) => ({ ...item }));
  if (roleSlug) {
    include[0] = {
      ...include[0],
      where: { slug: roleSlug },
      required: true,
    };
  }

  const { rows, count } = await User.findAndCountAll({
    where,
    include,
    distinct: true,
    paranoid: !includeDeleted,
    offset,
    limit,
    order: [[sortBy, sortDir]],
  });

  return {
    users: rows.map((user) => serializeUser(user, { includeDeleted })),
    pagination: buildPagination({ page, limit, total: count }),
  };
};

export const getUser = async (identifier) => {
  const user = await findByIdentifier(identifier);
  if (!user) throw notFound('user.not.found');
  return serializeUser(user);
};

export const createUser = async (payload, actor = null) => {
  const email = normalizeEmail(payload.email);
  if (!email) throw validationError('email.required', [{ field: 'email', message: 'email.required' }]);

  const password = String(payload.password || '');
  const strength = validatePasswordStrength(password);
  if (!strength.valid) {
    throw validationError(strength.message, [{ field: 'password', message: strength.message }]);
  }

  await assertEmailAndPhoneAvailable(payload);

  const baseUserName = payload.user_name || payload.username || userNameFromEmail(email);
  const hasExplicitRoles = payload.roles !== undefined || payload.role_slugs !== undefined || payload.role_ids !== undefined;
  if (actor && hasExplicitRoles && !getRolePermissions(actor.roles || []).includes(PERMISSIONS.ROLE_ASSIGN)) {
    throw forbidden('permission.role_assign.required');
  }
  const roles = await resolveRoles(payload);

  const created = await sequelize.transaction(async (transaction) => {
    const userName = await ensureUserName(baseUserName, null, transaction);

    const user = User.build({
      user_name: userName,
      email,
      phone_number: payload.phone_number || null,
      first_name: payload.first_name || null,
      last_name: payload.last_name || null,
      full_name: payload.full_name || null,
      avatar_url: payload.avatar_url || null,
      is_active: payload.is_active !== undefined ? Boolean(payload.is_active) : true,
      is_verified: payload.is_verified !== undefined ? Boolean(payload.is_verified) : false,
      parent_uuid: payload.parent_uuid || null,
      provider: payload.provider || 'local',
      features: payload.features || DEFAULT_FEATURES,
    });

    await user.setPassword(password);
    await user.save({ transaction });

    if (roles.length > 0) await user.setRoles(roles, { transaction });
    await Wallet.create({ user_id: user.id }, { transaction });

    return user;
  });

  return getUser(created.uuid);
};

export const updateUser = async (identifier, payload, actor = null) => {
  const user = await findByIdentifier(identifier, { paranoid: false });
  if (!user) throw notFound('user.not.found');
  if (user.deleted_at) throw notFound('user.not.found');

  await assertEmailAndPhoneAvailable(payload, user.uuid);

  const updateData = {};

  const allowFields = [
    'first_name',
    'last_name',
    'full_name',
    'avatar_url',
    'parent_uuid',
    'provider',
    'features',
  ];

  for (const field of allowFields) {
    if (payload[field] !== undefined) updateData[field] = payload[field];
  }

  if (payload.email !== undefined) updateData.email = normalizeEmail(payload.email);
  if (payload.phone_number !== undefined) updateData.phone_number = String(payload.phone_number || '').trim() || null;
  if (payload.is_active !== undefined) updateData.is_active = Boolean(payload.is_active);
  if (payload.is_verified !== undefined) updateData.is_verified = Boolean(payload.is_verified);

  if (payload.user_name !== undefined || payload.username !== undefined) {
    updateData.user_name = await ensureUserName(
      payload.user_name ?? payload.username,
      user.uuid,
    );
  }

  if (payload.password) {
    const strength = validatePasswordStrength(String(payload.password));
    if (!strength.valid) {
      throw validationError(strength.message, [{ field: 'password', message: strength.message }]);
    }
  }

  if (actor && actor.uuid === user.uuid && updateData.is_active === false) {
    throw forbidden('cannot.block.self');
  }

  if (actor && payload.is_active !== undefined && Boolean(payload.is_active) !== Boolean(user.is_active)) {
    const actorPermissions = getRolePermissions(actor.roles || []);
    if (!actorPermissions.includes(PERMISSIONS.USER_BLOCK) && !actorPermissions.includes(PERMISSIONS.USER_UPDATE_ALL)) {
      throw forbidden('permission.user_block.required');
    }
  }

  const shouldUpdateRoles =
    payload.roles !== undefined || payload.role_slugs !== undefined || payload.role_ids !== undefined;
  if (actor && shouldUpdateRoles && !getRolePermissions(actor.roles || []).includes(PERMISSIONS.ROLE_ASSIGN)) {
    throw forbidden('permission.role_assign.required');
  }

  await sequelize.transaction(async (transaction) => {
    await user.update(updateData, { transaction });

    if (payload.password) {
      await user.setPassword(String(payload.password));
      await user.save({ transaction });
      await revokeAllUserTokens(user.id);
    }

    if (shouldUpdateRoles) {
      const roles = await resolveRoles(payload, transaction);
      if (roles.length > 0) await user.setRoles(roles, { transaction });
    }
  });

  return getUser(user.uuid);
};

export const deleteUser = async (identifier, actor = null) => {
  const user = await findByIdentifier(identifier);
  if (!user) throw notFound('user.not.found');

  if (actor && actor.uuid === user.uuid) {
    throw forbidden('cannot.delete.self');
  }

  await revokeAllUserTokens(user.id);
  await user.destroy();
  return { uuid: user.uuid };
};

export const restoreUser = async (identifier) => {
  const user = await findByIdentifier(identifier, { paranoid: false });
  if (!user) throw notFound('user.not.found');
  if (!user.deleted_at) return serializeUser(user);

  await user.restore();
  const restored = await findByIdentifier(user.uuid);
  return serializeUser(restored);
};

export const setUserStatus = async (identifier, isActive, actor = null) => {
  const user = await findByIdentifier(identifier);
  if (!user) throw notFound('user.not.found');

  if (actor && actor.uuid === user.uuid && isActive === false) {
    throw forbidden('cannot.block.self');
  }

  await user.update({ is_active: Boolean(isActive) });
  if (!isActive) await revokeAllUserTokens(user.id);

  return getUser(user.uuid);
};

export const getUserStats = async () => {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [total, active, inactive, verified, unverified, newThisMonth, deleted] = await Promise.all([
    User.count(),
    User.count({ where: { is_active: true } }),
    User.count({ where: { is_active: false } }),
    User.count({ where: { is_verified: true } }),
    User.count({ where: { is_verified: false } }),
    User.count({ where: { created_at: { [Op.gte]: startOfMonth } } }),
    User.count({ paranoid: false, where: { deleted_at: { [Op.ne]: null } } }),
  ]);

  return {
    total,
    active,
    inactive,
    verified,
    unverified,
    new_this_month: newThisMonth,
    deleted,
  };
};

export const listRoles = async () => {
  const roles = await Role.findAll({
    include: [
      {
        model: Permission,
        as: 'permissions',
        through: { attributes: [] },
      },
    ],
    order: [['name', 'ASC']],
  });

  return roles.map((role) => ({
    uuid: role.uuid,
    name: role.name,
    slug: role.slug,
    description: role.description,
    is_system: role.is_system,
    permissions: (role.permissions || []).map((permission) => ({
      uuid: permission.uuid,
      name: permission.name,
      slug: permission.slug,
      group: permission.group,
    })),
  }));
};

export const listPermissions = async () => {
  const permissions = await Permission.findAll({ order: [['group', 'ASC'], ['slug', 'ASC']] });
  return permissions.map((permission) => ({
    uuid: permission.uuid,
    name: permission.name,
    slug: permission.slug,
    group: permission.group,
    description: permission.description,
  }));
};

export const listPermissionGroups = async () => {
  const [groups, permissions] = await Promise.all([
    PermissionGroup.findAll({ order: [['name', 'ASC']] }),
    Permission.findAll({ attributes: ['group'], raw: true }),
  ]);
  const known = new Set(groups.map((group) => group.slug));
  const legacy = [...new Set(permissions.map((permission) => permission.group).filter((group) => group && !known.has(group)))];
  return [...groups.map(({ uuid, name, slug }) => ({ uuid, name, slug })), ...legacy.map((slug) => ({ uuid: slug, name: slug.replaceAll('_', ' '), slug, legacy: true }))];
};

export const createPermissionGroup = async ({ name, slug }) => {
  if (await PermissionGroup.findOne({ where: { slug } })) throw conflict('permission_group.slug.already_exists');
  return PermissionGroup.create({ name, slug });
};

export const updatePermissionGroup = async (identifier, payload) => {
  let group = await PermissionGroup.findOne({ where: { [Op.or]: [{ uuid: identifier }, { slug: identifier }] } });
  const legacySlug = group ? null : String(identifier);
  if (!group && !await Permission.findOne({ where: { group: legacySlug } })) throw notFound('permission_group.not_found');
  if (payload.slug && payload.slug !== (group?.slug || legacySlug) && await PermissionGroup.findOne({ where: { slug: payload.slug } })) throw conflict('permission_group.slug.already_exists');
  const oldSlug = group?.slug || legacySlug;
  if (payload.slug && payload.slug !== oldSlug && await Permission.findOne({ where: { group: payload.slug } })) throw conflict('permission_group.slug.already_exists');
  await sequelize.transaction(async (transaction) => {
    if (group) await group.update(payload, { transaction });
    else group = await PermissionGroup.create({ name: payload.name || oldSlug.replaceAll('_', ' '), slug: payload.slug || oldSlug }, { transaction });
    if (payload.slug && payload.slug !== oldSlug) await Permission.update({ group: payload.slug }, { where: { group: oldSlug }, transaction });
  });
  return { uuid: group.uuid, name: group.name, slug: group.slug };
};

export const deletePermissionGroup = async (identifier) => {
  const group = await PermissionGroup.findOne({ where: { [Op.or]: [{ uuid: identifier }, { slug: identifier }] } });
  const slug = group?.slug || String(identifier);
  if (!group && !await Permission.findOne({ where: { group: slug } })) throw notFound('permission_group.not_found');
  await sequelize.transaction(async (transaction) => {
    await Permission.update({ group: null }, { where: { group: slug }, transaction });
    if (group) await group.destroy({ transaction });
  });
  return { uuid: group?.uuid || slug, deleted: true };
};

const serializePermission = (permission) => ({ uuid: permission.uuid, name: permission.name, slug: permission.slug, group: permission.group, description: permission.description });
const permissionGroupExists = async (slug) => Boolean(await PermissionGroup.findOne({ where: { slug } }) || await Permission.findOne({ where: { group: slug } }));

export const createPermission = async (payload) => {
  if (await Permission.findOne({ where: { slug: payload.slug } })) throw conflict('permission.slug.already_exists');
  if (payload.group && !await permissionGroupExists(payload.group)) throw badRequest('permission_group.not_found');
  return serializePermission(await Permission.create(payload));
};

export const updatePermission = async (identifier, payload) => {
  const permission = await Permission.findOne({ where: { [Op.or]: [{ uuid: identifier }, { slug: identifier }] } });
  if (!permission) throw notFound('permission.not_found');
  if (payload.slug && payload.slug !== permission.slug && await Permission.findOne({ where: { slug: payload.slug, id: { [Op.ne]: permission.id } } })) throw conflict('permission.slug.already_exists');
  if (payload.group && !await permissionGroupExists(payload.group)) throw badRequest('permission_group.not_found');
  await permission.update(payload);
  return serializePermission(permission);
};

export const deletePermission = async (identifier) => {
  const permission = await Permission.findOne({ where: { [Op.or]: [{ uuid: identifier }, { slug: identifier }] } });
  if (!permission) throw notFound('permission.not_found');
  await permission.setRoles([]);
  await permission.destroy();
  return { uuid: permission.uuid, deleted: true };
};

const resolveRolePermissions = async (slugs = [], transaction) => {
  const requested = [...new Set((Array.isArray(slugs) ? slugs : []).map((slug) => String(slug).trim()).filter(Boolean))];
  const permissions = requested.length
    ? await Permission.findAll({ where: { slug: { [Op.in]: requested } }, transaction })
    : [];
  if (permissions.length !== requested.length) {
    const found = new Set(permissions.map((permission) => permission.slug));
    throw badRequest('permission.not_found', requested.filter((slug) => !found.has(slug)));
  }
  return permissions;
};

const findRoleByIdentifier = (identifier) => Role.findOne({
  where: { [Op.or]: [{ uuid: identifier }, { slug: identifier }] },
});

export const createRole = async (payload = {}) => {
  const existing = await Role.findOne({ where: { slug: payload.slug } });
  if (existing) throw conflict('role.slug.already_exists', payload.slug);
  const transaction = await sequelize.transaction();
  let role;
  try {
    role = await Role.create({
      name: payload.name,
      slug: payload.slug,
      description: payload.description || null,
      is_system: false,
    }, { transaction });
    const permissions = await resolveRolePermissions(payload.permission_slugs, transaction);
    await role.setPermissions(permissions, { transaction });
    await transaction.commit();
  } catch (error) {
    if (!transaction.finished) await transaction.rollback();
    throw error;
  }
  const roles = await listRoles();
  return roles.find((item) => item.uuid === role.uuid);
};

export const updateRole = async (identifier, payload = {}) => {
  const role = await findRoleByIdentifier(identifier);
  if (!role) throw notFound('role.not_found');
  if (role.is_system && payload.slug && payload.slug !== role.slug) {
    throw forbidden('role.system.slug_immutable');
  }
  if (payload.slug && payload.slug !== role.slug) {
    const duplicate = await Role.findOne({ where: { slug: payload.slug, id: { [Op.ne]: role.id } } });
    if (duplicate) throw conflict('role.slug.already_exists', payload.slug);
  }
  const transaction = await sequelize.transaction();
  try {
    await role.update({
      ...(payload.name !== undefined ? { name: payload.name } : {}),
      ...(payload.slug !== undefined ? { slug: payload.slug } : {}),
      ...(payload.description !== undefined ? { description: payload.description || null } : {}),
    }, { transaction });
    if (payload.permission_slugs !== undefined) {
      const permissions = await resolveRolePermissions(payload.permission_slugs, transaction);
      await role.setPermissions(permissions, { transaction });
    }
    await transaction.commit();
  } catch (error) {
    if (!transaction.finished) await transaction.rollback();
    throw error;
  }
  const roles = await listRoles();
  return roles.find((item) => item.uuid === role.uuid);
};

export const deleteRole = async (identifier) => {
  const role = await Role.findOne({
    where: { [Op.or]: [{ uuid: identifier }, { slug: identifier }] },
    include: [{ model: User, as: 'users', attributes: ['id'], paranoid: false }],
  });
  if (!role) throw notFound('role.not_found');
  if (role.is_system) throw conflict('role.system.cannot_delete');
  if (role.users?.length) throw conflict('role.assigned.cannot_delete');
  await role.destroy();
  return { uuid: role.uuid, deleted: true };
};

export default {
  listUsers,
  getUser,
  createUser,
  updateUser,
  deleteUser,
  restoreUser,
  setUserStatus,
  getUserStats,
  listRoles,
  listPermissions,
  listPermissionGroups,
  createPermissionGroup,
  updatePermissionGroup,
  deletePermissionGroup,
  createPermission,
  updatePermission,
  deletePermission,
  createRole,
  updateRole,
  deleteRole,
};
