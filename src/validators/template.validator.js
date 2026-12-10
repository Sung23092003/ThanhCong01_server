import { z } from 'zod';

const boolish = z.union([z.boolean(), z.number(), z.string()]);
const idish = z.union([z.number(), z.string()]);
const tagsSchema = z.union([z.array(z.any()), z.string()]).optional().nullable();

const templateFields = {
  name: z.string().trim().min(1).max(200),
  slug: z.string().trim().min(1).max(200).optional().nullable(),
  description: z.string().max(20000).optional().nullable(),
  thumbnail_url: z.string().max(1000).optional().nullable(),
  preview_url: z.string().max(1000).optional().nullable(),
  thumbnail: z.string().max(1000).optional().nullable(),
  category_id: idish.optional().nullable(),
  price: z.union([z.number(), z.string()]).optional().nullable(),
  is_premium: boolish.optional().nullable(),
  is_editable: boolish.optional().nullable(),
  is_featured: boolish.optional().nullable(),
  is_active: boolish.optional().nullable(),
  status: z.string().max(30).optional().nullable(),
  template_type: z.string().max(30).optional().nullable(),
  html_template: z.string().optional().nullable(),
  design_data: z.any().optional().nullable(),
  designData: z.any().optional().nullable(),
  tags: tagsSchema,
  usage_count: z.union([z.number(), z.string()]).optional().nullable(),
  uuid: z.string().optional().nullable(),
  created_by_uuid: z.string().optional().nullable(),
  user_uuid: z.string().optional().nullable(),
};

export const createTemplateSchema = z
  .object({
    ...templateFields,
  })
  .passthrough();

export const updateTemplateSchema = z
  .object({
    id: idish.optional(),
    uuid: z.string().optional(),
    slug: z.string().trim().min(1).max(200).optional().nullable(),
    name: z.string().trim().min(1).max(200).optional(),
    description: z.string().max(20000).optional().nullable(),
    thumbnail_url: z.string().max(1000).optional().nullable(),
    preview_url: z.string().max(1000).optional().nullable(),
    thumbnail: z.string().max(1000).optional().nullable(),
    category_id: idish.optional().nullable(),
    price: z.union([z.number(), z.string()]).optional().nullable(),
    is_premium: boolish.optional().nullable(),
    is_editable: boolish.optional().nullable(),
    is_featured: boolish.optional().nullable(),
    is_active: boolish.optional().nullable(),
    status: z.string().max(30).optional().nullable(),
    template_type: z.string().max(30).optional().nullable(),
    html_template: z.string().optional().nullable(),
    design_data: z.any().optional().nullable(),
    designData: z.any().optional().nullable(),
    tags: tagsSchema,
    usage_count: z.union([z.number(), z.string()]).optional().nullable(),
  })
  .passthrough();

export const deleteTemplateSchema = z
  .object({
    id: idish.optional(),
    uuid: z.string().optional(),
    slug: z.string().optional(),
    ids: z.union([z.array(idish), idish]).optional(),
    uuids: z.union([z.array(z.string()), z.string()]).optional(),
  })
  .passthrough();

export const toggleFavoriteSchema = z
  .object({
    template_id: idish.optional(),
    id: idish.optional(),
    uuid: z.string().optional(),
    slug: z.string().optional(),
  })
  .passthrough();

export default {
  createTemplateSchema,
  updateTemplateSchema,
  deleteTemplateSchema,
  toggleFavoriteSchema,
};
