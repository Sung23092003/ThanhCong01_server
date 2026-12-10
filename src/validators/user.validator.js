import { z } from 'zod';

const phoneRegex = /^[0-9+\-\s().]{6,30}$/;

export const registerSchema = z.object({
  user_name: z.string().trim().min(1).max(100).optional().nullable(),
  username: z.string().trim().min(1).max(100).optional().nullable(),
  email: z.string().trim().email().max(191),
  password: z.string().min(1).max(200),
  first_name: z.string().trim().max(100).optional().nullable(),
  last_name: z.string().trim().max(100).optional().nullable(),
  full_name: z.string().trim().max(200).optional().nullable(),
  phone_number: z.string().trim().regex(phoneRegex).max(30).optional().nullable(),
  parent_uuid: z.string().uuid().optional().nullable(),
});

export const loginSchema = z.object({
  user_name: z.string().trim().min(1).max(191).optional(),
  username: z.string().trim().min(1).max(191).optional(),
  email: z.string().trim().email().max(191).optional(),
  password: z.string().min(1).max(200),
  captcha_token: z.string().optional().nullable(),
  captcha_provider: z.string().optional().nullable(),
}).refine((value) => value.user_name || value.username || value.email, {
  message: 'user_name.required',
  path: ['user_name'],
});

export const loginSocialSchema = z.object({
  provider: z.string().trim().max(30).optional().default('google'),
  credential: z.string().min(1).optional(),
  id_token: z.string().min(1).optional(),
  token: z.string().min(1).optional(),
  google_token: z.string().min(1).optional(),
  captcha_token: z.string().optional().nullable(),
  captcha_provider: z.string().optional().nullable(),
}).refine((value) => value.credential || value.id_token || value.token || value.google_token, {
  message: 'credential.required',
  path: ['credential'],
});

export const refreshSchema = z.object({
  refresh_token: z.string().min(1).optional(),
}).optional();

export const updateProfileSchema = z.object({
  uuid: z.string().uuid().optional(),
  user_name: z.string().trim().min(1).max(100).optional(),
  first_name: z.string().trim().max(100).optional().nullable(),
  last_name: z.string().trim().max(100).optional().nullable(),
  full_name: z.string().trim().max(200).optional().nullable(),
  email: z.string().trim().email().max(191).optional(),
  phone_number: z.string().trim().regex(phoneRegex).max(30).optional().nullable().or(z.literal('')),
  avatar_url: z.string().trim().max(500).optional().nullable().or(z.literal('')),
  is_active: z.union([z.boolean(), z.number(), z.string()]).optional(),
});

export const changePasswordSchema = z.object({
  old_password: z.string().min(1).max(200).optional(),
  current_password: z.string().min(1).max(200).optional(),
  new_password: z.string().min(1).max(200).optional(),
  password: z.string().min(1).max(200).optional(),
  re_new_password: z.string().min(1).max(200).optional(),
  confirm_password: z.string().min(1).max(200).optional(),
}).refine((value) => value.old_password || value.current_password, {
  message: 'old_password.required',
  path: ['old_password'],
}).refine((value) => value.new_password || value.password, {
  message: 'new_password.required',
  path: ['new_password'],
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email().max(191),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(1).max(200),
});

const rolesSchema = z.array(z.union([
  z.string(),
  z.object({ slug: z.string(), name: z.string().optional(), uuid: z.string().optional() }).passthrough(),
])).optional();

export const createUserSchema = z.object({
  user_name: z.string().trim().min(1).max(100).optional().nullable(),
  username: z.string().trim().min(1).max(100).optional().nullable(),
  email: z.string().trim().email().max(191),
  password: z.string().min(1).max(200),
  first_name: z.string().trim().max(100).optional().nullable(),
  last_name: z.string().trim().max(100).optional().nullable(),
  full_name: z.string().trim().max(200).optional().nullable(),
  phone_number: z.string().trim().regex(phoneRegex).max(30).optional().nullable().or(z.literal('')),
  avatar_url: z.string().trim().max(500).optional().nullable().or(z.literal('')),
  is_active: z.union([z.boolean(), z.number(), z.string()]).optional(),
  is_verified: z.union([z.boolean(), z.number(), z.string()]).optional(),
  parent_uuid: z.string().uuid().optional().nullable().or(z.literal('')),
  roles: rolesSchema,
  role_slugs: z.array(z.string()).optional(),
  role_ids: z.array(z.union([z.number(), z.string()])).optional(),
  features: z.record(z.any()).optional(),
  provider: z.string().max(30).optional(),
});

export const updateUserSchema = z.object({
  user_name: z.string().trim().min(1).max(100).optional(),
  username: z.string().trim().min(1).max(100).optional(),
  email: z.string().trim().email().max(191).optional(),
  password: z.string().min(1).max(200).optional(),
  first_name: z.string().trim().max(100).optional().nullable(),
  last_name: z.string().trim().max(100).optional().nullable(),
  full_name: z.string().trim().max(200).optional().nullable(),
  phone_number: z.string().trim().regex(phoneRegex).max(30).optional().nullable().or(z.literal('')),
  avatar_url: z.string().trim().max(500).optional().nullable().or(z.literal('')),
  is_active: z.union([z.boolean(), z.number(), z.string()]).optional(),
  is_verified: z.union([z.boolean(), z.number(), z.string()]).optional(),
  parent_uuid: z.string().uuid().optional().nullable().or(z.literal('')),
  roles: rolesSchema,
  role_slugs: z.array(z.string()).optional(),
  role_ids: z.array(z.union([z.number(), z.string()])).optional(),
  features: z.record(z.any()).optional(),
  provider: z.string().max(30).optional(),
});

export const statusSchema = z.object({
  is_active: z.union([z.boolean(), z.number(), z.string()]).optional(),
  status: z.union([z.string(), z.boolean(), z.number()]).optional(),
  active: z.union([z.boolean(), z.number(), z.string()]).optional(),
});

export default {
  registerSchema,
  loginSchema,
  loginSocialSchema,
  refreshSchema,
  updateProfileSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  createUserSchema,
  updateUserSchema,
  statusSchema,
};
