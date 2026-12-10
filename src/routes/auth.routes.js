import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { authRateLimiter } from '../middlewares/rateLimit.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  loginSocialSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from '../validators/user.validator.js';

const router = Router();

router.post('/register', authRateLimiter, validate(registerSchema), asyncHandler(authController.register));
router.post('/login', authRateLimiter, validate(loginSchema), asyncHandler(authController.login));
router.post('/loginSocial', authRateLimiter, validate(loginSocialSchema), asyncHandler(authController.loginSocial));
router.post('/login-social', authRateLimiter, validate(loginSocialSchema), asyncHandler(authController.loginSocial));

router.get('/refresh', asyncHandler(authController.refresh));
router.post('/refresh', asyncHandler(authController.refresh));
router.post('/logout', asyncHandler(authController.logout));

router.get('/profile', authenticate, asyncHandler(authController.profile));
router.get('/me', authenticate, asyncHandler(authController.profile));
router.put('/profile', authenticate, validate(updateProfileSchema), asyncHandler(authController.updateProfile));
router.post('/changePassword', authenticate, validate(changePasswordSchema), asyncHandler(authController.changePassword));
router.post('/change-password', authenticate, validate(changePasswordSchema), asyncHandler(authController.changePassword));

router.post('/sendResetPassword', authRateLimiter, validate(forgotPasswordSchema), asyncHandler(authController.forgotPassword));
router.post('/forgot-password', authRateLimiter, validate(forgotPasswordSchema), asyncHandler(authController.forgotPassword));
router.post('/reset-password', authRateLimiter, validate(resetPasswordSchema), asyncHandler(authController.resetPassword));

export default router;
