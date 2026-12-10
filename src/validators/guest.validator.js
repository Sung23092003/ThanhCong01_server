import { z } from 'zod';

const idish = z.union([z.number(), z.string()]);
const optionalText = (max = 50000) => z.string().max(max).optional().nullable();

const guestFields = {
  guest_name: z.string().max(255).optional().nullable(),
  name: z.string().max(255).optional().nullable(),
  full_name: z.string().max(255).optional().nullable(),
  fullName: z.string().max(255).optional().nullable(),
  phone: z.string().max(30).optional().nullable(),
  phone_number: z.string().max(30).optional().nullable(),
  phoneNumber: z.string().max(30).optional().nullable(),
  email: z.string().max(191).optional().nullable(),
  address: z.string().max(500).optional().nullable(),
  group_name: z.string().max(255).optional().nullable(),
  groupName: z.string().max(255).optional().nullable(),
  group: z.string().max(255).optional().nullable(),
  side: z.string().max(30).optional().nullable(),
  category: z.string().max(100).optional().nullable(),
  number_of_guests: z.union([z.number(), z.string()]).optional().nullable(),
  numberOfGuests: z.union([z.number(), z.string()]).optional().nullable(),
  guest_count: z.union([z.number(), z.string()]).optional().nullable(),
  guestCount: z.union([z.number(), z.string()]).optional().nullable(),
  guests: z.union([z.number(), z.string(), z.array(z.string())]).optional().nullable(),
  status: z.string().max(30).optional().nullable(),
  attendance: z.string().max(30).optional().nullable(),
  rsvp_status: z.string().max(30).optional().nullable(),
  rsvpStatus: z.string().max(30).optional().nullable(),
  event_types: z.any().optional().nullable(),
  eventTypes: z.any().optional().nullable(),
  events: z.any().optional().nullable(),
  event_type: z.any().optional().nullable(),
  table_number: z.union([z.number(), z.string()]).optional().nullable(),
  tableNumber: z.union([z.number(), z.string()]).optional().nullable(),
  table: z.union([z.number(), z.string()]).optional().nullable(),
  seat_number: z.union([z.number(), z.string()]).optional().nullable(),
  seatNumber: z.union([z.number(), z.string()]).optional().nullable(),
  seat: z.union([z.number(), z.string()]).optional().nullable(),
  note: optionalText(50000),
  message: optionalText(50000),
  is_vip: z.union([z.boolean(), z.number(), z.string()]).optional().nullable(),
  isVip: z.union([z.boolean(), z.number(), z.string()]).optional().nullable(),
  vip: z.union([z.boolean(), z.number(), z.string()]).optional().nullable(),
};

const invitationReferenceFields = {
  invitation_uuid: z.string().max(100).optional().nullable(),
  invitationUuid: z.string().max(100).optional().nullable(),
  invitation_id: idish.optional().nullable(),
  invitationId: idish.optional().nullable(),
  uuid: z.string().max(100).optional().nullable(),
  slug: z.string().max(255).optional().nullable(),
};

const hasGuestName = (data) =>
  Boolean(data.guest_name || data.name || data.full_name || data.fullName);

export const createGuestSchema = z
  .object({
    ...invitationReferenceFields,
    ...guestFields,
  })
  .passthrough()
  .refine(hasGuestName, {
    message: 'guest.name.required',
    path: ['guest_name'],
  });

export const updateGuestSchema = z
  .object({
    ...guestFields,
  })
  .passthrough();

export const deleteGuestSchema = z
  .object({
    uuid: idish.optional(),
    id: idish.optional(),
    uuids: z.array(idish).optional(),
    ids: z.array(idish).optional(),
  })
  .passthrough();

export const importGuestsSchema = z
  .object({
    ...invitationReferenceFields,
    guests: z.array(z.any()).optional(),
    data: z.array(z.any()).optional(),
    items: z.array(z.any()).optional(),
    rows: z.array(z.any()).optional(),
  })
  .passthrough();

export default {
  createGuestSchema,
  updateGuestSchema,
  deleteGuestSchema,
  importGuestsSchema,
};
