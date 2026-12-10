import { z } from 'zod';

const nameField = z
  .string()
  .trim()
  .min(1, 'guest_list.name.required')
  .max(255, 'guest_list.name.too_long');

export const createGuestListSchema = z
  .object({
    name: nameField,
    // Slug do backend sinh ra; cho phép client gợi ý nhưng không bắt buộc.
    slug: z.string().trim().max(255).optional().nullable(),
  })
  .passthrough();

export const updateGuestListSchema = z
  .object({
    name: nameField.optional(),
    slug: z.string().trim().max(255).optional().nullable(),
  })
  .passthrough()
  .refine((data) => data.name !== undefined || data.slug !== undefined, {
    message: 'guest_list.update.empty',
    path: ['name'],
  });

export const updateGuestListStatusSchema = z
  .object({
    status: z.enum(['active', 'disabled']).optional(),
    active: z.union([z.boolean(), z.number(), z.string()]).optional(),
  })
  .passthrough()
  .refine((data) => data.status !== undefined || data.active !== undefined, {
    message: 'guest_list.status.required',
    path: ['status'],
  });

export const deleteGuestListSchema = z
  .object({
    uuid: z.string().max(100).optional(),
    id: z.union([z.number(), z.string()]).optional(),
    uuids: z.array(z.string()).optional(),
  })
  .passthrough();

export const resolveGuestListSchema = z
  .object({
    invitation: z.string().trim().max(255).optional().nullable(),
    invitation_slug: z.string().trim().max(255).optional().nullable(),
    invitationSlug: z.string().trim().max(255).optional().nullable(),
    slug: z.string().trim().max(255).optional().nullable(),
    guest_list_slug: z.string().trim().max(255).optional().nullable(),
    guestListSlug: z.string().trim().max(255).optional().nullable(),
  })
  .passthrough();

export default {
  createGuestListSchema,
  updateGuestListSchema,
  updateGuestListStatusSchema,
  deleteGuestListSchema,
  resolveGuestListSchema,
};
