import { z } from 'zod';

const boolish = z.union([z.boolean(), z.number(), z.string()]);
const idish = z.union([z.number(), z.string()]);
const optionalText = (max = 20000) => z.string().max(max).optional().nullable();
const optionalJson = z.any().optional().nullable();

const invitationFields = {
  id: idish.optional(),
  uuid: z.string().max(100).optional().nullable(),
  user_uuid: z.string().max(100).optional().nullable(),
  user_id: idish.optional().nullable(),
  template_id: idish.optional().nullable(),
  template_type: z.string().max(30).optional().nullable(),
  title: z.string().max(255).optional().nullable(),
  slug: z.string().max(255).optional().nullable(),
  description: optionalText(20000),
  meta_description: optionalText(20000),
  thumbnail_url: z.string().max(1000).optional().nullable(),
  html_content: z.string().optional().nullable(),
  design_data: optionalJson,
  designData: optionalJson,
  image_data: optionalJson,
  custom_field_data: optionalJson,
  map_data: optionalJson,
  date_field_data: optionalJson,
  music_data: optionalJson,
  music_url: z.string().max(1000).optional().nullable(),
  music_autoplay: boolish.optional().nullable(),
  groom_name: z.string().max(150).optional().nullable(),
  bride_name: z.string().max(150).optional().nullable(),
  event_date: z.string().max(30).optional().nullable(),
  event_time: z.string().max(30).optional().nullable(),
  event_location: z.string().max(500).optional().nullable(),
  event_address: optionalText(20000),
  open_effect: z.string().max(50).optional().nullable(),
  fall_effect: z.string().max(50).optional().nullable(),
  fall_custom_icons: optionalJson,
  fall_custom_icon: optionalJson,
  envelope_template: idish.optional().nullable(),
  event_visibility: optionalJson,
  visibility: z.string().max(30).optional().nullable(),
  wishes_password: z.string().max(255).optional().nullable(),
  rsvp_password: z.string().max(255).optional().nullable(),
  wishes_visibility: z.string().max(30).optional().nullable(),
  rsvp_visibility: z.string().max(30).optional().nullable(),
  gift_visibility: z.string().max(30).optional().nullable(),
  status: z.string().max(30).optional().nullable(),
  is_premium: boolish.optional().nullable(),
  version_note: z.string().max(255).optional().nullable(),
  editor_id: z.string().max(100).optional().nullable(),
};

export const createInvitationSchema = z
  .object({
    ...invitationFields,
  })
  .passthrough();

export const updateInvitationSchema = z
  .object({
    ...invitationFields,
  })
  .passthrough();

export const deleteInvitationSchema = z
  .object({
    uuid: idish.optional(),
    id: idish.optional(),
    slug: z.string().max(255).optional(),
    uuids: z.array(idish).optional(),
    ids: z.array(idish).optional(),
  })
  .passthrough();

export const invitationLockSchema = z
  .object({
    uuid: idish.optional(),
    id: idish.optional(),
    slug: z.string().max(255).optional(),
    editor_id: z.string().max(100).optional().nullable(),
  })
  .passthrough();

export const restoreInvitationVersionSchema = z
  .object({
    version_number: z.union([z.number(), z.string()]),
  })
  .passthrough();

export default {
  createInvitationSchema,
  updateInvitationSchema,
  deleteInvitationSchema,
  invitationLockSchema,
  restoreInvitationVersionSchema,
};
