import * as userService from '../services/user.service.js';

const parseStatus = (payload) => {
  if (payload.is_active !== undefined) {
    return ['true', '1', 'yes', true, 1].includes(payload.is_active);
  }
  if (payload.active !== undefined) {
    return ['true', '1', 'yes', true, 1].includes(payload.active);
  }
  if (payload.status !== undefined) {
    const value = payload.status;
    if (typeof value === 'boolean') return value;
    return ['true', '1', 'yes', 'active', 'enabled'].includes(String(value).toLowerCase());
  }
  return null;
};

export const listUsers = async (req, res) => {
  const result = await userService.listUsers(req.query);
  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'success',
    data: result.users,
    users: result.users,
    pagination: result.pagination,
  });
};

export const getUser = async (req, res) => {
  const user = await userService.getUser(req.params.id);
  return res.status(200).json({ code: 200, status: true, msg: 'success', data: user });
};

export const createUser = async (req, res) => {
  const user = await userService.createUser(req.body, req.user);
  return res.status(201).json({
    code: 201,
    status: true,
    msg: 'user.created',
    message: 'user.created',
    data: user,
  });
};

export const updateUser = async (req, res) => {
  const user = await userService.updateUser(req.params.id, req.body, req.user);
  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'user.updated',
    message: 'user.updated',
    data: user,
  });
};

export const deleteUser = async (req, res) => {
  const result = await userService.deleteUser(req.params.id, req.user);
  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'user.deleted',
    message: 'user.deleted',
    data: result,
  });
};

export const restoreUser = async (req, res) => {
  const user = await userService.restoreUser(req.params.id);
  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'user.restored',
    message: 'user.restored',
    data: user,
  });
};

export const updateStatus = async (req, res) => {
  const isActive = parseStatus(req.body);
  if (isActive === null) {
    return res.status(422).json({
      code: 422,
      status: false,
      msg: 'is_active.required',
      message: 'is_active.required',
    });
  }

  const user = await userService.setUserStatus(req.params.id, isActive, req.user);
  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'user.status.updated',
    message: 'user.status.updated',
    data: user,
  });
};

export const stats = async (req, res) => {
  const data = await userService.getUserStats();
  return res.status(200).json({ code: 200, status: true, msg: 'success', data });
};

export const roles = async (req, res) => {
  const data = await userService.listRoles();
  return res.status(200).json({ code: 200, status: true, msg: 'success', data });
};

export const permissions = async (req, res) => {
  const data = await userService.listPermissions();
  return res.status(200).json({ code: 200, status: true, msg: 'success', data });
};

export const permissionGroups = async (_req, res) => res.status(200).json({ code: 200, status: true, msg: 'success', data: await userService.listPermissionGroups() });
export const createPermission = async (req, res) => res.status(201).json({ code: 201, status: true, msg: 'permission.created', data: await userService.createPermission(req.body) });
export const updatePermission = async (req, res) => res.status(200).json({ code: 200, status: true, msg: 'permission.updated', data: await userService.updatePermission(req.params.id, req.body) });
export const deletePermission = async (req, res) => res.status(200).json({ code: 200, status: true, msg: 'permission.deleted', data: await userService.deletePermission(req.params.id) });
export const createPermissionGroup = async (req, res) => res.status(201).json({ code: 201, status: true, msg: 'permission_group.created', data: await userService.createPermissionGroup(req.body) });
export const updatePermissionGroup = async (req, res) => res.status(200).json({ code: 200, status: true, msg: 'permission_group.updated', data: await userService.updatePermissionGroup(req.params.id, req.body) });
export const deletePermissionGroup = async (req, res) => res.status(200).json({ code: 200, status: true, msg: 'permission_group.deleted', data: await userService.deletePermissionGroup(req.params.id) });

export const createRole = async (req, res) => {
  const data = await userService.createRole(req.body);
  return res.status(201).json({ code: 201, status: true, msg: 'role.created', data });
};

export const updateRole = async (req, res) => {
  const data = await userService.updateRole(req.params.id, req.body);
  return res.status(200).json({ code: 200, status: true, msg: 'role.updated', data });
};

export const deleteRole = async (req, res) => {
  const data = await userService.deleteRole(req.params.id);
  return res.status(200).json({ code: 200, status: true, msg: 'role.deleted', data });
};

export default {
  listUsers,
  getUser,
  createUser,
  updateUser,
  deleteUser,
  restoreUser,
  updateStatus,
  stats,
  roles,
  permissions,
  permissionGroups,
  createPermission,
  updatePermission,
  deletePermission,
  createPermissionGroup,
  updatePermissionGroup,
  deletePermissionGroup,
  createRole,
  updateRole,
  deleteRole,
};
