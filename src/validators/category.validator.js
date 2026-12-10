import { z } from 'zod';

const boolish = z.union([z.boolean(), z.number(), z.string()]);
const idish = z.union([z.number(), z.string()]);

const categoryFields = {
  name: z.string().trim().min(1).max(150),
  slug: z.string().trim().min(1).max(150).optional().nullable(),
  description: z.string().max(5000).optional().nullable(),
  icon: z.string().max(100).optional().nullable(),
  display_order: z.union([z.number(), z.string()]).optional().nullable(),
  is_active: boolish.optional().nullable(),
};

export const createCategorySchema = z
  .object({
    ...categoryFields,
  })
  .passthrough();

export const updateCategorySchema = z
  .object({
    id: idish.optional(),
    uuid: z.string().optional(),
    slug: z.string().trim().min(1).max(150).optional().nullable(),
    name: z.string().trim().min(1).max(150).optional(),
    description: z.string().max(5000).optional().nullable(),
    icon: z.string().max(100).optional().nullable(),
    display_order: z.union([z.number(), z.string()]).optional().nullable(),
    is_active: boolish.optional().nullable(),
  })
  .passthrough();

export const deleteCategorySchema = z
  .object({
    id: idish.optional(),
    uuid: z.string().optional(),
    slug: z.string().optional(),
  })
  .passthrough();

export default {
  createCategorySchema,
  updateCategorySchema,
  deleteCategorySchema,
};
