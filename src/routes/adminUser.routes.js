import { Router } from 'express';
import * as userController from '../controllers/user.controller.js';
import { authenticate, requirePermission } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { PERMISSIONS } from '../constants/permissions.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  createUserSchema,
  statusSchema,
  updateUserSchema,
} from '../validators/user.validator.js';

const router = Router();

router.use(authenticate);

router.get(
  '/stats',
  requirePermission(PERMISSIONS.USER_VIEW_ALL, PERMISSIONS.USER_VIEW),
  asyncHandler(userController.stats),
);

router.get(
  '/',
  requirePermission(PERMISSIONS.USER_VIEW_ALL, PERMISSIONS.USER_VIEW),
  asyncHandler(userController.listUsers),
);
router.post(
  '/',
  requirePermission(PERMISSIONS.USER_CREATE_ALL, PERMISSIONS.USER_CREATE),
  validate(createUserSchema),
  asyncHandler(userController.createUser),
);

router.get(
  '/:id',
  requirePermission(PERMISSIONS.USER_VIEW_ALL, PERMISSIONS.USER_VIEW),
  asyncHandler(userController.getUser),
);
router.put(
  '/:id',
  requirePermission(PERMISSIONS.USER_UPDATE_ALL, PERMISSIONS.USER_UPDATE),
  validate(updateUserSchema),
  asyncHandler(userController.updateUser),
);
router.patch(
  '/:id/status',
  requirePermission(PERMISSIONS.USER_BLOCK, PERMISSIONS.USER_UPDATE_ALL, PERMISSIONS.USER_UPDATE),
  validate(statusSchema),
  asyncHandler(userController.updateStatus),
);
router.delete(
  '/:id',
  requirePermission(PERMISSIONS.USER_DELETE_ALL, PERMISSIONS.USER_DELETE),
  asyncHandler(userController.deleteUser),
);
router.post(
  '/:id/restore',
  requirePermission(PERMISSIONS.USER_RESTORE_ALL, PERMISSIONS.USER_RESTORE),
  asyncHandler(userController.restoreUser),
);

export default router;
