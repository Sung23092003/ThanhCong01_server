import { z } from 'zod';

const permissionSlugs = z.array(z.string().trim().min(1)).optional();

export const createRoleSchema = z.object({
  name: z.string().trim().min(1).max(150),
  slug: z.string().trim().min(1).max(100).regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/),
  description: z.string().trim().max(500).optional().nullable(),
  permission_slugs: permissionSlugs,
});

export const updateRoleSchema = z.object({
  name: z.string().trim().min(1).max(150).optional(),
  slug: z.string().trim().min(1).max(100).regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/).optional(),
  description: z.string().trim().max(500).optional().nullable(),
  permission_slugs: permissionSlugs,
});

const slug = z.string().trim().min(1).max(120).regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/);
export const createPermissionSchema = z.object({
  name: z.string().trim().min(1).max(150), slug,
  group: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).optional().nullable(),
});
export const updatePermissionSchema = createPermissionSchema.partial();
export const createPermissionGroupSchema = z.object({ name: z.string().trim().min(1).max(120), slug: slug.max(80) });
export const updatePermissionGroupSchema = createPermissionGroupSchema.partial();
