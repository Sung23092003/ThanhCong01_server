import { z } from 'zod';

const idish = z.union([z.number(), z.string()]);
const optionalText = (max = 50000) => z.string().max(max).optional().nullable();
const htmlContent = z.string().max(5_000_000).optional().nullable();

const homePageReferenceFields = {
  id: idish.optional().nullable(),
  home_page_id: idish.optional().nullable(),
  homePageId: idish.optional().nullable(),
  home_page_uuid: z.string().max(100).optional().nullable(),
  homePageUuid: z.string().max(100).optional().nullable(),
  uuid: idish.optional().nullable(),
};

const userReferenceFields = {
  uuid: idish.optional().nullable(),
  user_uuid: z.string().max(100).optional().nullable(),
  userUuid: z.string().max(100).optional().nullable(),
  user_id: idish.optional().nullable(),
  userId: idish.optional().nullable(),
};

const contentFields = {
  domain: optionalText(255),
  host: optionalText(255),
  site: optionalText(255),
  title: optionalText(255),
  html_content: htmlContent,
  htmlContent: htmlContent,
  html: htmlContent,
  content: htmlContent,
  thumbnail_url: optionalText(1000),
  thumbnailUrl: optionalText(1000),
  status: optionalText(30),
  metadata: z.any().optional(),
};

export const updateHomePageSchema = z
  .object({
    ...homePageReferenceFields,
    ...userReferenceFields,
    ...contentFields,
  })
  .passthrough();

export const createAgencyHomePageSchema = z
  .object({
    ...userReferenceFields,
    ...contentFields,
  })
  .passthrough();

export default {
  updateHomePageSchema,
  createAgencyHomePageSchema,
};
