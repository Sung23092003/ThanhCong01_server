import { Op, fn, col } from 'sequelize';
import Guest, { GUEST_STATUSES, normalizeStatus } from '../models/guest.model.js';
import Invitation from '../models/invitation.model.js';
import { isAdminActor } from './guestInteraction.service.js';
import { forbidden, notFound, validationError } from '../utils/errors.js';
import { buildRangePagination, resolveRange } from '../utils/pagination.js';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_LIMIT = 1000;
const MAX_IMPORT_ROWS = 5000;

const normalizeString = (value, max = 1000) => {
  if (value === undefined || value === null) return null;
  const result = String(value).trim();
  if (!result) return null;
  return result.slice(0, max);
};

const parseList = (value) => {
  if (value === undefined || value === null || value === '') return [];
  const values = Array.isArray(value) ? value : [value];
  return values
    .flatMap((item) => (Array.isArray(item) ? item : String(item).split(',')))
    .map((item) => String(item).trim())
    .filter(Boolean);
};

const parseBoolean = (value, fallback = false) => {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  const normalized = String(value).trim().toLowerCase();
  if (['1', 'true', 'yes', 'y', 'on', 'vip'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'n', 'off'].includes(normalized)) return false;
  return fallback;
};

const parseEventTypes = (value) => {
  if (value === undefined || value === null || value === '') return [];
  if (Array.isArray(value)) {
    return value
      .flatMap((item) => (Array.isArray(item) ? item : String(item).split(',')))
      .map((item) => String(item).trim())
      .filter(Boolean);
  }
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parseEventTypes(parsed);
    } catch {
      // fall back to comma-separated values
    }
    return value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
};

const serializeJson = (value) => {
  if (value === undefined || value === null) return null;
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
};

const normalizeGuestCount = (value, fallback = 1) => {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return fallback;
  return Math.min(parsed, 10000);
};

const serializeInvitation = (invitation) => {
  const plain = invitation?.get ? invitation.get({ plain: true }) : invitation;
  if (!plain) return null;

  return {
    id: plain.id,
    uuid: plain.uuid,
    title: plain.title,
    slug: plain.slug,
    status: plain.status,
    thumbnail_url: plain.thumbnail_url ?? null,
    event_date: plain.event_date ?? null,
    groom_name: plain.groom_name ?? null,
    bride_name: plain.bride_name ?? null,
    user_id: plain.user_id ?? null,
    user_uuid: plain.user_uuid ?? null,
  };
};

const serializeGuest = (guest) => {
  const plain = guest?.get ? guest.get({ plain: true }) : guest;
  if (!plain) return null;

  const eventTypes = parseEventTypes(plain.event_types);
  const status = normalizeStatus(plain.status);
  const numberOfGuests = Number(plain.number_of_guests) || 0;

  return {
    id: plain.id,
    uuid: plain.uuid,
    invitation_id: plain.invitation_id ?? null,
    invitation_uuid: plain.invitation_uuid ?? null,
    guest_name: plain.guest_name || 'Khách',
    name: plain.guest_name || 'Khách',
    phone: plain.phone ?? null,
    email: plain.email ?? null,
    address: plain.address ?? null,
    group_name: plain.group_name ?? null,
    group: plain.group_name ?? null,
    side: plain.side ?? null,
    category: plain.category ?? null,
    number_of_guests: numberOfGuests,
    guests: numberOfGuests,
    status,
    attendance: status,
    event_types: eventTypes,
    events: eventTypes,
    table_number: plain.table_number ?? null,
    seat_number: plain.seat_number ?? null,
    note: plain.note ?? null,
    is_vip: Boolean(plain.is_vip),
    created_by_uuid: plain.created_by_uuid ?? null,
    created_at: plain.created_at ?? plain.createdAt ?? null,
    updated_at: plain.updated_at ?? plain.updatedAt ?? null,
  };
};

const canManageInvitation = (invitation, actor) => {
  if (!actor) return false;
  if (isAdminActor(actor)) return true;
  if (invitation.user_uuid && actor.uuid && invitation.user_uuid === actor.uuid) {
    return true;
  }
  if (invitation.user_id && actor.id && Number(invitation.user_id) === Number(actor.id)) {
    return true;
  }
  return false;
};

const ensureManageAccess = (invitation, actor) => {
  if (!actor) throw forbidden('forbidden');
  if (!canManageInvitation(invitation, actor)) {
    throw forbidden('guest.forbidden');
  }
};

const findInvitation = async (identifier) => {
  const value = normalizeString(identifier, 255);
  if (!value) throw validationError('invitation.identifier.required');

  let where;
  if (UUID_RE.test(value)) where = { uuid: value };
  else if (/^\d+$/.test(value)) where = { id: Number.parseInt(value, 10) };
  else where = { slug: value.toLowerCase() };

  const invitation = await Invitation.findOne({ where });
  if (!invitation) throw notFound('invitation.not.found');
  return invitation;
};

const findGuest = async (identifier) => {
  const value = normalizeString(identifier, 255);
  if (!value) throw validationError('guest.identifier.required');

  let where;
  if (UUID_RE.test(value)) where = { uuid: value };
  else if (/^\d+$/.test(value)) where = { id: Number.parseInt(value, 10) };
  else where = { uuid: value };

  const guest = await Guest.findOne({ where });
  if (!guest) throw notFound('guest.not.found');

  const invitation = await Invitation.findByPk(guest.invitation_id);
  if (!invitation) throw notFound('invitation.not.found');

  return { guest, invitation };
};

const buildGuestWhere = (invitationId, query = {}) => {
  const where = { invitation_id: invitationId };

  const statuses = parseList(query.status ?? query['status[]'])
    .filter((status) => status.toLowerCase() !== 'all')
    .map((status) => normalizeStatus(status));
  if (statuses.length === 1) where.status = statuses[0];
  else if (statuses.length > 1) where.status = { [Op.in]: statuses };

  const groupName = normalizeString(query.group_name ?? query.groupName ?? query.group, 255);
  if (groupName) where.group_name = groupName;

  const side = normalizeString(query.side, 30);
  if (side) where.side = side;

  const category = normalizeString(query.category, 100);
  if (category) where.category = category;

  if (query.is_vip !== undefined) {
    where.is_vip = parseBoolean(query.is_vip);
  }

  const keyword = normalizeString(query.keyword ?? query.search ?? query.q, 200);
  if (keyword) {
    const like = { [Op.like]: `%${keyword}%` };
    where[Op.or] = [
      { guest_name: like },
      { phone: like },
      { email: like },
      { address: like },
      { group_name: like },
      { note: like },
    ];
  }

  return where;
};

const computeStats = async (invitationId) => {
  const rows = await Guest.findAll({
    where: { invitation_id: invitationId },
    attributes: [
      'status',
      [fn('COUNT', col('id')), 'total'],
      [fn('SUM', col('number_of_guests')), 'guests'],
    ],
    group: ['status'],
    raw: true,
  });

  const stats = {
    total: 0,
    total_guests: 0,
    invited: 0,
    pending: 0,
    attending: 0,
    declined: 0,
    invited_guests: 0,
    pending_guests: 0,
    attending_guests: 0,
    declined_guests: 0,
  };

  for (const row of rows) {
    const status = normalizeStatus(row.status);
    const total = Number(row.total) || 0;
    const guests = Number(row.guests) || 0;

    stats.total += total;
    stats.total_guests += guests;
    if (GUEST_STATUSES.includes(status)) {
      stats[status] += total;
      stats[`${status}_guests`] += guests;
    }
  }

  stats.summary = {
    total: stats.total,
    total_guests: stats.total_guests,
    invited: stats.invited,
    pending: stats.pending,
    attending: stats.attending,
    declined: stats.declined,
    invited_guests: stats.invited_guests,
    pending_guests: stats.pending_guests,
    attending_guests: stats.attending_guests,
    declined_guests: stats.declined_guests,
  };

  return stats;
};

const normalizeGuestPayload = (payload = {}, actor = null, invitation = null) => {
  const guestName = normalizeString(
    payload.guest_name ?? payload.name ?? payload.full_name ?? payload.fullName,
    255,
  );
  if (!guestName) throw validationError('guest.name.required');

  const data = {
    guest_name: guestName,
    phone: normalizeString(payload.phone ?? payload.phone_number ?? payload.phoneNumber, 30),
    email: normalizeString(payload.email, 191),
    address: normalizeString(payload.address, 500),
    group_name: normalizeString(
      payload.group_name ?? payload.groupName ?? payload.group,
      255,
    ),
    side: normalizeString(payload.side, 30),
    category: normalizeString(payload.category, 100),
    number_of_guests: normalizeGuestCount(
      payload.number_of_guests
      ?? payload.numberOfGuests
      ?? payload.guest_count
      ?? payload.guestCount
      ?? payload.guests,
    ),
    status: normalizeStatus(
      payload.status ?? payload.attendance ?? payload.rsvp_status ?? payload.rsvpStatus ?? 'invited',
    ),
    table_number: normalizeString(payload.table_number ?? payload.tableNumber ?? payload.table, 50),
    seat_number: normalizeString(payload.seat_number ?? payload.seatNumber ?? payload.seat, 50),
    note: normalizeString(payload.note ?? payload.message, 50000),
    is_vip: parseBoolean(payload.is_vip ?? payload.isVip ?? payload.vip),
  };

  const eventTypes = parseEventTypes(
    payload.event_types ?? payload.eventTypes ?? payload.events ?? payload.event_type,
  );
  if (eventTypes.length > 0) data.event_types = serializeJson(eventTypes);

  if (invitation) {
    data.invitation_id = invitation.id;
    data.invitation_uuid = invitation.uuid;
  }
  if (actor?.uuid) data.created_by_uuid = actor.uuid;

  return data;
};

const updateGuestPayload = (payload = {}) => {
  const data = {};

  const assignString = (key, ...aliases) => {
    const value = aliases.find((alias) => payload[alias] !== undefined);
    if (value !== undefined) data[key] = normalizeString(payload[value], key === 'note' ? 50000 : 500);
  };

  if (
    payload.guest_name !== undefined
    || payload.name !== undefined
    || payload.full_name !== undefined
    || payload.fullName !== undefined
  ) {
    const name = normalizeString(
      payload.guest_name ?? payload.name ?? payload.full_name ?? payload.fullName,
      255,
    );
    if (!name) throw validationError('guest.name.required');
    data.guest_name = name;
  }

  assignString('phone', 'phone', 'phone_number', 'phoneNumber');
  assignString('email', 'email');
  assignString('address', 'address');
  assignString('group_name', 'group_name', 'groupName', 'group');
  assignString('side', 'side');
  assignString('category', 'category');
  assignString('table_number', 'table_number', 'tableNumber', 'table');
  assignString('seat_number', 'seat_number', 'seatNumber', 'seat');
  assignString('note', 'note', 'message');

  if (
    payload.number_of_guests !== undefined
    || payload.numberOfGuests !== undefined
    || payload.guest_count !== undefined
    || payload.guestCount !== undefined
    || payload.guests !== undefined
  ) {
    data.number_of_guests = normalizeGuestCount(
      payload.number_of_guests
      ?? payload.numberOfGuests
      ?? payload.guest_count
      ?? payload.guestCount
      ?? payload.guests,
    );
  }

  if (
    payload.status !== undefined
    || payload.attendance !== undefined
    || payload.rsvp_status !== undefined
    || payload.rsvpStatus !== undefined
  ) {
    data.status = normalizeStatus(
      payload.status ?? payload.attendance ?? payload.rsvp_status ?? payload.rsvpStatus,
    );
  }

  if (payload.is_vip !== undefined || payload.isVip !== undefined || payload.vip !== undefined) {
    data.is_vip = parseBoolean(payload.is_vip ?? payload.isVip ?? payload.vip);
  }

  if (
    payload.event_types !== undefined
    || payload.eventTypes !== undefined
    || payload.events !== undefined
    || payload.event_type !== undefined
  ) {
    data.event_types = serializeJson(
      parseEventTypes(
        payload.event_types ?? payload.eventTypes ?? payload.events ?? payload.event_type,
      ),
    );
  }

  return data;
};

export const listGuests = async (invitationIdentifier, query = {}, actor = null) => {
  const invitation = await findInvitation(invitationIdentifier);
  ensureManageAccess(invitation, actor);

  const range = resolveRange(query, { defaultLimit: 20, maxLimit: MAX_LIMIT });
  const where = buildGuestWhere(invitation.id, query);

  const [result, stats] = await Promise.all([
    Guest.findAndCountAll({
      where,
      order: [['created_at', 'DESC'], ['id', 'DESC']],
      limit: range.limit,
      offset: range.offset,
    }),
    computeStats(invitation.id),
  ]);

  return {
    invitation: serializeInvitation(invitation),
    guests: result.rows.map(serializeGuest),
    stats: {
      ...stats,
      filtered_total: Number(result.count) || 0,
    },
    pagination: buildRangePagination({
      page: range.page,
      limit: range.limit,
      total: Number(result.count) || 0,
      from: range.from,
      to: range.to,
    }),
  };
};

export const getGuest = async (identifier, actor = null) => {
  const { guest, invitation } = await findGuest(identifier);
  ensureManageAccess(invitation, actor);

  return {
    guest: serializeGuest(guest),
    invitation: serializeInvitation(invitation),
  };
};

export const createGuest = async (invitationIdentifier, payload = {}, actor = null) => {
  const invitation = await findInvitation(invitationIdentifier);
  ensureManageAccess(invitation, actor);

  const guest = await Guest.create(normalizeGuestPayload(payload, actor, invitation));
  return {
    guest: serializeGuest(guest),
    invitation: serializeInvitation(invitation),
  };
};

export const updateGuest = async (identifier, payload = {}, actor = null) => {
  const { guest, invitation } = await findGuest(identifier);
  ensureManageAccess(invitation, actor);

  const data = updateGuestPayload(payload);
  if (Object.keys(data).length === 0) {
    throw validationError('guest.update.empty');
  }

  await guest.update(data);
  return {
    guest: serializeGuest(guest),
    invitation: serializeInvitation(invitation),
  };
};

export const deleteGuest = async (identifier, actor = null) => {
  const { guest, invitation } = await findGuest(identifier);
  ensureManageAccess(invitation, actor);

  const uuid = guest.uuid;
  const id = guest.id;
  await guest.destroy();

  return { deleted: 1, uuid, id };
};

export const bulkDeleteGuests = async (payload = {}, actor = null) => {
  if (!actor) throw forbidden('forbidden');

  const identifiers = parseList(
    payload.uuids ?? payload.ids ?? payload.uuid ?? payload.id,
  );
  if (identifiers.length === 0) throw validationError('uuid.required');

  const clauses = identifiers.map((identifier) =>
    UUID_RE.test(identifier)
      ? { uuid: identifier }
      : { id: Number.parseInt(identifier, 10) },
  ).filter((clause) => Number.isFinite(clause.id) || clause.uuid);

  if (clauses.length === 0) throw validationError('uuid.required');

  const guests = await Guest.findAll({
    where: { [Op.or]: clauses },
    attributes: ['id', 'uuid', 'invitation_id'],
  });
  if (guests.length === 0) return { deleted: 0, uuids: identifiers };

  const invitationIds = Array.from(new Set(guests.map((guest) => guest.invitation_id)));
  const invitations = await Invitation.findAll({
    where: { id: { [Op.in]: invitationIds } },
    attributes: ['id', 'user_id', 'user_uuid'],
  });
  const invitationMap = new Map(invitations.map((invitation) => [invitation.id, invitation]));

  const deletableIds = guests
    .filter((guest) => {
      const invitation = invitationMap.get(guest.invitation_id);
      return invitation ? canManageInvitation(invitation, actor) : false;
    })
    .map((guest) => guest.id);

  if (deletableIds.length === 0) {
    throw forbidden('guest.forbidden');
  }

  const deleted = await Guest.destroy({ where: { id: { [Op.in]: deletableIds } } });
  const deletedUuids = guests
    .filter((guest) => deletableIds.includes(guest.id))
    .map((guest) => guest.uuid);

  return {
    deleted,
    uuids: deletedUuids,
    skipped: guests.length - deletedUuids.length,
  };
};

export const importGuests = async (invitationIdentifier, payload = {}, actor = null) => {
  const invitation = await findInvitation(invitationIdentifier);
  ensureManageAccess(invitation, actor);

  const rawRows = Array.isArray(payload)
    ? payload
    : payload.guests ?? payload.data ?? payload.items ?? payload.rows ?? [];
  if (!Array.isArray(rawRows)) throw validationError('guests.required');
  if (rawRows.length === 0) throw validationError('guests.required');
  if (rawRows.length > MAX_IMPORT_ROWS) {
    throw validationError('guests.import.too_many', { max: MAX_IMPORT_ROWS });
  }

  const records = [];
  const errors = [];

  rawRows.forEach((row, index) => {
    if (!row || typeof row !== 'object') {
      errors.push({ index, message: 'guest.invalid' });
      return;
    }
    try {
      records.push(normalizeGuestPayload(row, actor, invitation));
    } catch (error) {
      errors.push({ index, message: error.message || 'guest.invalid' });
    }
  });

  const created = records.length > 0
    ? await Guest.bulkCreate(records, { validate: true, individualHooks: true })
    : [];

  return {
    imported: created.length,
    skipped: rawRows.length - created.length,
    total: rawRows.length,
    errors,
    guests: created.map(serializeGuest),
    invitation: serializeInvitation(invitation),
  };
};

export const exportGuests = async (invitationIdentifier, query = {}, actor = null) => {
  const invitation = await findInvitation(invitationIdentifier);
  ensureManageAccess(invitation, actor);

  const where = buildGuestWhere(invitation.id, query);
  const [guests, stats] = await Promise.all([
    Guest.findAll({
      where,
      order: [['created_at', 'DESC'], ['id', 'DESC']],
    }),
    computeStats(invitation.id),
  ]);

  return {
    invitation: serializeInvitation(invitation),
    guests: guests.map(serializeGuest),
    stats,
    total: guests.length,
  };
};

export default {
  listGuests,
  getGuest,
  createGuest,
  updateGuest,
  deleteGuest,
  bulkDeleteGuests,
  importGuests,
  exportGuests,
};
