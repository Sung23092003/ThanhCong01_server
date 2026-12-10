import express, { Router } from 'express';
import * as mediaController from '../controllers/media.controller.js';
import * as settingController from '../controllers/setting.controller.js';
import * as announcementController from '../controllers/announcement.controller.js';
import { authenticate, requirePermission } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { PERMISSIONS } from '../constants/permissions.js';
import env from '../config/env.js';
import {
  confirmUploadSchema,
  createFolderSchema,
  deleteFileSchema,
  deleteFolderSchema,
  presignUploadSchema,
  renameFolderSchema,
} from '../validators/media.validator.js';

const router = Router();

// ── Maintenance mode ────────────────────────────────────────────────────────
router.get('/maintenance', asyncHandler(settingController.getMaintenanceStatus));
router.put(
  '/maintenance',
  authenticate,
  requirePermission(PERMISSIONS.ONLINE_CARD_MANAGEMENT),
  asyncHandler(settingController.updateMaintenanceStatus),
);

// ── Announcements (thông báo cho người dùng) ────────────────────────────────
router.get('/announcement/active', asyncHandler(announcementController.getActiveAnnouncement));
router.get(
  '/announcement',
  authenticate,
  requirePermission(PERMISSIONS.ONLINE_CARD_MANAGEMENT),
  asyncHandler(announcementController.listAnnouncements),
);
router.post(
  '/announcement',
  authenticate,
  requirePermission(PERMISSIONS.ONLINE_CARD_MANAGEMENT),
  asyncHandler(announcementController.createAnnouncement),
);
router.put(
  '/announcement/:id',
  authenticate,
  requirePermission(PERMISSIONS.ONLINE_CARD_MANAGEMENT),
  asyncHandler(announcementController.updateAnnouncement),
);
router.delete(
  '/announcement/:id',
  authenticate,
  requirePermission(PERMISSIONS.ONLINE_CARD_MANAGEMENT),
  asyncHandler(announcementController.deleteAnnouncement),
);

// ── Upload flow (presigned-style) ───────────────────────────────────────────
router.post(
  '/upload',
  authenticate,
  validate(presignUploadSchema),
  asyncHandler(mediaController.presignUpload),
);

// The browser uploads raw bytes directly to this URL, without an auth header.
router.put(
  '/upload/:token',
  express.raw({ type: () => true, limit: env.uploads.maxBytes }),
  asyncHandler(mediaController.receiveUpload),
);

router.post(
  '/confirmUpload',
  authenticate,
  validate(confirmUploadSchema),
  asyncHandler(mediaController.confirmUpload),
);

// ── Files ───────────────────────────────────────────────────────────────────
router.get('/listFiles', authenticate, asyncHandler(mediaController.listFiles));
router.delete(
  '/deleteFile',
  authenticate,
  validate(deleteFileSchema),
  asyncHandler(mediaController.deleteFile),
);
router.post(
  '/deleteFile',
  authenticate,
  validate(deleteFileSchema),
  asyncHandler(mediaController.deleteFile),
);
router.delete(
  '/file',
  authenticate,
  validate(deleteFileSchema),
  asyncHandler(mediaController.deleteFile),
);

// ── Folders ─────────────────────────────────────────────────────────────────
router.get('/folder', authenticate, asyncHandler(mediaController.listFolders));
router.post(
  '/folder',
  authenticate,
  validate(createFolderSchema),
  asyncHandler(mediaController.createFolder),
);
router.put(
  '/folder',
  authenticate,
  validate(renameFolderSchema),
  asyncHandler(mediaController.renameFolder),
);
router.delete(
  '/folder',
  authenticate,
  validate(deleteFolderSchema),
  asyncHandler(mediaController.deleteFolder),
);

router.post(
  '/renameFolder',
  authenticate,
  validate(renameFolderSchema),
  asyncHandler(mediaController.renameFolder),
);
router.post(
  '/folder/rename',
  authenticate,
  validate(renameFolderSchema),
  asyncHandler(mediaController.renameFolder),
);
router.post(
  '/deleteFolder',
  authenticate,
  validate(deleteFolderSchema),
  asyncHandler(mediaController.deleteFolder),
);
router.post(
  '/folder/delete',
  authenticate,
  validate(deleteFolderSchema),
  asyncHandler(mediaController.deleteFolder),
);

export default router;
