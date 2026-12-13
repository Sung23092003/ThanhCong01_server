import { Router } from 'express';
import * as categoryController from '../controllers/category.controller.js';
import * as templateController from '../controllers/template.controller.js';
import * as invitationController from '../controllers/invitation.controller.js';
import * as guestInteractionController from '../controllers/guestInteraction.controller.js';
import * as guestController from '../controllers/guest.controller.js';
import * as guestListController from '../controllers/guestList.controller.js';
import * as homePageController from '../controllers/homePage.controller.js';
import { authenticate, optionalAuth, requirePermission } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { PERMISSIONS } from '../constants/permissions.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  createCategorySchema,
  deleteCategorySchema,
  updateCategorySchema,
} from '../validators/category.validator.js';
import {
  createTemplateSchema,
  deleteTemplateSchema,
  toggleFavoriteSchema,
  updateTemplateSchema,
} from '../validators/template.validator.js';
import {
  createInvitationSchema,
  deleteInvitationSchema,
  invitationLockSchema,
  restoreInvitationVersionSchema,
  updateInvitationSchema,
} from '../validators/invitation.validator.js';
import {
  createRsvpSchema,
  createWishSchema,
  deleteGuestInteractionSchema,
} from '../validators/guestInteraction.validator.js';
import {
  createGuestSchema,
  deleteGuestSchema,
  importGuestsSchema,
  updateGuestSchema,
} from '../validators/guest.validator.js';
import {
  createGuestListSchema,
  deleteGuestListSchema,
  resolveGuestListSchema,
  updateGuestListSchema,
  updateGuestListStatusSchema,
} from '../validators/guestList.validator.js';
import {
  createAgencyHomePageSchema,
  updateHomePageSchema,
} from '../validators/homePage.validator.js';

const router = Router();

// ── Categories ──────────────────────────────────────────────────────────────
router.get('/categories', optionalAuth, asyncHandler(categoryController.listCategories));
router.get('/categories/:id', optionalAuth, asyncHandler(categoryController.getCategory));
router.post(
  '/categories',
  authenticate,
  requirePermission(PERMISSIONS.CATEGORY_CREATE),
  validate(createCategorySchema),
  asyncHandler(categoryController.createCategory),
);
router.put(
  '/categories',
  authenticate,
  requirePermission(PERMISSIONS.CATEGORY_UPDATE),
  validate(updateCategorySchema),
  asyncHandler(categoryController.updateCategory),
);
router.delete(
  '/categories',
  authenticate,
  requirePermission(PERMISSIONS.CATEGORY_DELETE),
  validate(deleteCategorySchema),
  asyncHandler(categoryController.deleteCategory),
);

// ── Templates ───────────────────────────────────────────────────────────────
router.get('/templates', optionalAuth, asyncHandler(templateController.listTemplates));
router.get('/templates/:id', optionalAuth, asyncHandler(templateController.getTemplate));
router.post(
  '/templates',
  authenticate,
  requirePermission(PERMISSIONS.TEMPLATE_CREATE),
  validate(createTemplateSchema),
  asyncHandler(templateController.createTemplate),
);
router.put(
  '/templates',
  authenticate,
  requirePermission(PERMISSIONS.TEMPLATE_UPDATE),
  validate(updateTemplateSchema),
  asyncHandler(templateController.updateTemplate),
);
router.patch(
  '/templates/:id/status',
  authenticate,
  requirePermission(PERMISSIONS.TEMPLATE_UPDATE),
  asyncHandler(templateController.updateTemplateStatus),
);
router.delete(
  '/templates',
  authenticate,
  requirePermission(PERMISSIONS.TEMPLATE_DELETE),
  validate(deleteTemplateSchema),
  asyncHandler(templateController.deleteTemplate),
);
router.delete(
  '/templates/:id',
  authenticate,
  requirePermission(PERMISSIONS.TEMPLATE_DELETE),
  asyncHandler(templateController.deleteTemplate),
);

// ── Favorites ───────────────────────────────────────────────────────────────
router.post(
  '/toggleFavorite',
  authenticate,
  validate(toggleFavoriteSchema),
  asyncHandler(templateController.toggleFavorite),
);

// ── Home page ───────────────────────────────────────────────────────────────
router.get('/home_page_get', asyncHandler(homePageController.getHomePage));
router.put(
  '/home_page',
  authenticate,
  requirePermission(PERMISSIONS.ONLINE_CARD_MANAGEMENT),
  validate(updateHomePageSchema),
  asyncHandler(homePageController.updateHomePage),
);
router.get(
  '/home_page_list_admin',
  authenticate,
  requirePermission(PERMISSIONS.ONLINE_CARD_MANAGEMENT),
  asyncHandler(homePageController.listAgencyHomePages),
);
router.post(
  '/home_page_add_admin',
  authenticate,
  requirePermission(PERMISSIONS.ONLINE_CARD_MANAGEMENT),
  validate(createAgencyHomePageSchema),
  asyncHandler(homePageController.addAgencyHomePage),
);
router.get(
  '/home_template_get',
  authenticate,
  requirePermission(PERMISSIONS.ONLINE_CARD_MANAGEMENT),
  asyncHandler(homePageController.getHomePageTemplates),
);
router.get(
  '/home_page_html/:id',
  asyncHandler(homePageController.getHomePageHtml),
);
router.get(
  '/home_template_html/:id',
  asyncHandler(homePageController.getHomeTemplateHtml),
);

// ── Invitations ─────────────────────────────────────────────────────────────
// Public singular endpoint: /api/v1/wedding/invitation?slug=...
router.get(
  '/invitation',
  optionalAuth,
  asyncHandler(invitationController.getPublicInvitation),
);

// Lightweight OG endpoint for the Cloudflare Worker (no html_content):
// /api/v1/wedding/invitation-og?slug=...
router.get(
  '/invitation-og',
  optionalAuth,
  asyncHandler(invitationController.getInvitationOg),
);

router.get(
  '/invitations',
  optionalAuth,
  asyncHandler(invitationController.listInvitations),
);
router.get(
  '/invitations/:id',
  optionalAuth,
  asyncHandler(invitationController.getInvitation),
);
router.post(
  '/invitations',
  authenticate,
  validate(createInvitationSchema),
  asyncHandler(invitationController.createInvitation),
);
router.put(
  '/invitations',
  authenticate,
  validate(updateInvitationSchema),
  asyncHandler(invitationController.updateInvitation),
);
router.delete(
  '/invitations',
  authenticate,
  validate(deleteInvitationSchema),
  asyncHandler(invitationController.deleteInvitation),
);
router.put(
  '/invitations/:id',
  authenticate,
  validate(updateInvitationSchema),
  asyncHandler(invitationController.updateInvitation),
);
router.delete(
  '/invitations/:id',
  authenticate,
  asyncHandler(invitationController.deleteInvitation),
);

router.post(
  '/invitations/:id/duplicate',
  authenticate,
  asyncHandler(invitationController.duplicateInvitation),
);
router.put(
  '/invitations/:id/publish',
  authenticate,
  validate(updateInvitationSchema),
  asyncHandler(invitationController.publishInvitation),
);
router.post(
  '/invitations/:id/publish',
  authenticate,
  validate(updateInvitationSchema),
  asyncHandler(invitationController.publishInvitation),
);
router.get(
  '/invitations/:id/versions',
  authenticate,
  asyncHandler(invitationController.getInvitationVersions),
);
router.post(
  '/invitations/:id/restore',
  authenticate,
  validate(restoreInvitationVersionSchema),
  asyncHandler(invitationController.restoreInvitationVersion),
);
router.post(
  '/invitations/:id/versions/:versionNumber/restore',
  authenticate,
  asyncHandler(invitationController.restoreInvitationVersion),
);

// ── RSVP / Wishes ───────────────────────────────────────────────────────────
// Public submissions from the invitation page.
router.post(
  '/rsvp',
  optionalAuth,
  validate(createRsvpSchema),
  asyncHandler(guestInteractionController.createRsvp),
);
router.post(
  '/wishes',
  optionalAuth,
  validate(createWishSchema),
  asyncHandler(guestInteractionController.createWish),
);

// Dashboard/admin grouped lists. Non-admin users only see their own invitations.
router.get(
  '/rsvpAdmin',
  authenticate,
  asyncHandler(guestInteractionController.listRsvpAdmin),
);
router.delete(
  '/rsvpAdmin',
  authenticate,
  validate(deleteGuestInteractionSchema),
  asyncHandler(guestInteractionController.deleteRsvpAdmin),
);
router.get(
  '/wishesAdmin',
  authenticate,
  asyncHandler(guestInteractionController.listWishesAdmin),
);
router.delete(
  '/wishesAdmin',
  authenticate,
  validate(deleteGuestInteractionSchema),
  asyncHandler(guestInteractionController.deleteWishesAdmin),
);

// ── Guests ──────────────────────────────────────────────────────────────────
// Owner (or admin) guest management. Supports both invitation-scoped paths and
// flat /guests paths for clients that keep the invitation identifier in query/body.
router.get(
  '/invitations/:id/guests',
  authenticate,
  asyncHandler(guestController.listGuests),
);
router.post(
  '/invitations/:id/guests',
  authenticate,
  validate(createGuestSchema),
  asyncHandler(guestController.createGuest),
);
router.get(
  '/invitations/:id/guests/export',
  authenticate,
  asyncHandler(guestController.exportGuests),
);
router.post(
  '/invitations/:id/guests/import',
  authenticate,
  validate(importGuestsSchema),
  asyncHandler(guestController.importGuests),
);

router.get('/guests', authenticate, asyncHandler(guestController.listGuests));
router.get('/guests/export', authenticate, asyncHandler(guestController.exportGuests));
router.post(
  '/guests/import',
  authenticate,
  validate(importGuestsSchema),
  asyncHandler(guestController.importGuests),
);
router.post(
  '/guests',
  authenticate,
  validate(createGuestSchema),
  asyncHandler(guestController.createGuest),
);
router.delete(
  '/guests',
  authenticate,
  validate(deleteGuestSchema),
  asyncHandler(guestController.bulkDeleteGuests),
);
router.get('/guests/:id', authenticate, asyncHandler(guestController.getGuest));
router.put(
  '/guests/:id',
  authenticate,
  validate(updateGuestSchema),
  asyncHandler(guestController.updateGuest),
);
router.patch(
  '/guests/:id',
  authenticate,
  validate(updateGuestSchema),
  asyncHandler(guestController.updateGuest),
);
router.delete('/guests/:id', authenticate, asyncHandler(guestController.deleteGuest));

// ── Guest lists (named share links, reuse the same invitation HTML) ────────
// Public resolve must stay before /guest-lists/:uuid.
router.get(
  '/guest-lists/resolve',
  validate(resolveGuestListSchema),
  asyncHandler(guestListController.resolvePublicGuestList),
);
router.get(
  '/invitations/:id/guest-lists',
  authenticate,
  asyncHandler(guestListController.listGuestLists),
);
router.post(
  '/invitations/:id/guest-lists',
  authenticate,
  validate(createGuestListSchema),
  asyncHandler(guestListController.createGuestList),
);
router.get(
  '/guest-lists/:uuid',
  authenticate,
  asyncHandler(guestListController.getGuestList),
);
router.put(
  '/guest-lists/:uuid',
  authenticate,
  validate(updateGuestListSchema),
  asyncHandler(guestListController.updateGuestList),
);
router.patch(
  '/guest-lists/:uuid',
  authenticate,
  validate(updateGuestListStatusSchema),
  asyncHandler(guestListController.updateGuestListStatus),
);
router.delete(
  '/guest-lists/:uuid',
  authenticate,
  validate(deleteGuestListSchema),
  asyncHandler(guestListController.deleteGuestList),
);

// ── Edit locks ──────────────────────────────────────────────────────────────
router.post(
  '/invitation_lock_check',
  authenticate,
  validate(invitationLockSchema),
  asyncHandler(invitationController.checkInvitationLock),
);
router.post(
  '/invitation_lock',
  authenticate,
  validate(invitationLockSchema),
  asyncHandler(invitationController.acquireInvitationLock),
);
router.post(
  '/invitation_lock_refresh',
  authenticate,
  validate(invitationLockSchema),
  asyncHandler(invitationController.refreshInvitationLock),
);
router.delete(
  '/invitation_unlock',
  authenticate,
  validate(invitationLockSchema),
  asyncHandler(invitationController.unlockInvitation),
);

export default router;
