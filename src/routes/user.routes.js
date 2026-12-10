import { Router } from 'express';
import authRoutes from './auth.routes.js';
import adminUserRoutes from './adminUser.routes.js';
import billingRoutes from './billing.routes.js';
import * as userController from '../controllers/user.controller.js';
import { authenticate, requirePermission } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { PERMISSIONS } from '../constants/permissions.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { createPermissionGroupSchema, createPermissionSchema, createRoleSchema, updatePermissionGroupSchema, updatePermissionSchema, updateRoleSchema } from '../validators/role.validator.js';

const router = Router();

router.use('/users', adminUserRoutes);

router.get('/roles', authenticate, requirePermission(PERMISSIONS.ROLE_VIEW, PERMISSIONS.ROLE_ASSIGN, PERMISSIONS.ROLE_CREATE, PERMISSIONS.ROLE_UPDATE, PERMISSIONS.ROLE_DELETE), asyncHandler(userController.roles));
router.post('/roles', authenticate, requirePermission(PERMISSIONS.ROLE_CREATE), validate(createRoleSchema), asyncHandler(userController.createRole));
router.put('/roles/:id', authenticate, requirePermission(PERMISSIONS.ROLE_UPDATE), validate(updateRoleSchema), asyncHandler(userController.updateRole));
router.delete('/roles/:id', authenticate, requirePermission(PERMISSIONS.ROLE_DELETE), asyncHandler(userController.deleteRole));
router.get('/permissions', authenticate, requirePermission(PERMISSIONS.PERMISSION_VIEW, PERMISSIONS.PERMISSION_UPDATE, PERMISSIONS.ROLE_ASSIGN, PERMISSIONS.ROLE_CREATE, PERMISSIONS.ROLE_UPDATE), asyncHandler(userController.permissions));
router.get('/permission-groups', authenticate, requirePermission(PERMISSIONS.PERMISSION_VIEW), asyncHandler(userController.permissionGroups));
router.post('/permissions', authenticate, requirePermission(PERMISSIONS.PERMISSION_UPDATE), validate(createPermissionSchema), asyncHandler(userController.createPermission));
router.put('/permissions/:id', authenticate, requirePermission(PERMISSIONS.PERMISSION_UPDATE), validate(updatePermissionSchema), asyncHandler(userController.updatePermission));
router.delete('/permissions/:id', authenticate, requirePermission(PERMISSIONS.PERMISSION_UPDATE), asyncHandler(userController.deletePermission));
router.post('/permission-groups', authenticate, requirePermission(PERMISSIONS.PERMISSION_UPDATE), validate(createPermissionGroupSchema), asyncHandler(userController.createPermissionGroup));
router.put('/permission-groups/:id', authenticate, requirePermission(PERMISSIONS.PERMISSION_UPDATE), validate(updatePermissionGroupSchema), asyncHandler(userController.updatePermissionGroup));
router.delete('/permission-groups/:id', authenticate, requirePermission(PERMISSIONS.PERMISSION_UPDATE), asyncHandler(userController.deletePermissionGroup));

router.use('/', billingRoutes);
router.use('/', authRoutes);

export default router;
