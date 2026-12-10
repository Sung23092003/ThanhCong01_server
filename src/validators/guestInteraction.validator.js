import { z } from 'zod';

const idish = z.union([z.number(), z.string()]);
const optionalText = (max = 50000) => z.string().max(max).optional().nullable();

const invitationReferenceFields = {
  invitation_uuid: z.string().max(100).optional().nullable(),
  invitationUuid: z.string().max(100).optional().nullable(),
  invitation_id: idish.optional().nullable(),
  invitationId: idish.optional().nullable(),
  uuid: z.string().max(100).optional().nullable(),
  slug: z.string().max(255).optional().nullable(),
};

const passwordFields = {
  password: z.string().max(255).optional().nullable(),
  passwordWishes: z.string().max(255).optional().nullable(),
  wishesPassword: z.string().max(255).optional().nullable(),
  wishes_password: z.string().max(255).optional().nullable(),
  password_wishes: z.string().max(255).optional().nullable(),
  passwordRsvp: z.string().max(255).optional().nullable(),
  rsvpPassword: z.string().max(255).optional().nullable(),
  rsvp_password: z.string().max(255).optional().nullable(),
  password_rsvp: z.string().max(255).optional().nullable(),
};

export const createWishSchema = z
  .object({
    ...invitationReferenceFields,
    ...passwordFields,
    guest_name: z.string().max(255).optional().nullable(),
    name: z.string().max(255).optional().nullable(),
    phone: z.string().max(30).optional().nullable(),
    email: z.string().max(191).optional().nullable(),
    message: optionalText(50000),
    content: optionalText(50000),
    wish: optionalText(50000),
  })
  .passthrough();

export const createRsvpSchema = z
  .object({
    ...invitationReferenceFields,
    ...passwordFields,
    guest_name: z.string().max(255).optional().nullable(),
    name: z.string().max(255).optional().nullable(),
    phone: z.string().max(30).optional().nullable(),
    email: z.string().max(191).optional().nullable(),
    number_of_guests: z.union([z.number(), z.string()]).optional().nullable(),
    numberOfGuests: z.union([z.number(), z.string()]).optional().nullable(),
    guest_count: z.union([z.number(), z.string()]).optional().nullable(),
    guests: z.union([z.number(), z.string(), z.array(z.string())]).optional().nullable(),
    status: z.string().max(30).optional().nullable(),
    attendance: z.string().max(30).optional().nullable(),
    attending: z.union([z.boolean(), z.number(), z.string()]).optional().nullable(),
    participation: z.string().max(30).optional().nullable(),
    event_types: z.any().optional().nullable(),
    eventTypes: z.any().optional().nullable(),
    events: z.any().optional().nullable(),
    event_type: z.any().optional().nullable(),
    message: optionalText(50000),
    note: optionalText(50000),
    content: optionalText(50000),
  })
  .passthrough();

export const deleteGuestInteractionSchema = z
  .object({
    uuid: idish.optional(),
    id: idish.optional(),
    uuids: z.array(idish).optional(),
    ids: z.array(idish).optional(),
  })
  .passthrough();

export default {
  createWishSchema,
  createRsvpSchema,
  deleteGuestInteractionSchema,
};
