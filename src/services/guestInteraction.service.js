import { Op, fn, col } from 'sequelize';
import Invitation from '../models/invitation.model.js';
import Rsvp, { normalizeStatus as normalizeRsvpStatus } from '../models/rsvp.model.js';
import Wish from '../models/wish.model.js';
import { PERMISSIONS } from '../constants/permissions.js';
import { forbidden, notFound, validationError } from '../utils/errors.js';
import { buildRangePagination, resolveRange } from '../utils/pagination.js';
import { getRolePermissions, getRoleSlugs } from '../utils/serializers.js';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_LIMIT = 2000;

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

const safeJsonParse = (value, fallback = null) => {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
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
    const parsed = safeJsonParse(value, null);
    if (Array.isArray(parsed)) return parseEventTypes(parsed);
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

const getActorPermissions = (actor) =>
  new Set(getRolePermissions(Array.isArray(actor?.roles) ? actor.roles : []));

export const isAdminActor = (actor) => {
  const roles = getRoleSlugs(Array.isArray(actor?.roles) ? actor.roles : [])
    .map((role) => String(role).toLowerCase());
  return roles.includes('admin') || roles.includes('super-admin') || roles.includes('super_admin');
};

export const hasPermission = (actor, permission) => {
  if (!actor) return false;
  if (isAdminActor(actor)) return true;
  const permissions = getActorPermissions(actor);
  return permissions.has('*') || permissions.has(permission);
};

export const buildInvitationAccessWhere = (actor, permission) => {
  if (!actor) return { status: 'published' };
  if (hasPermission(actor, permission)) return {};

  const clauses = [];
  if (actor.uuid) clauses.push({ user_uuid: actor.uuid });
  if (actor.id) clauses.push({ user_id: actor.id });

  return clauses.length > 0
    ? { [Op.or]: clauses }
    : { id: { [Op.in]: [] } };
};

export const identifierToWhere = (identifier) => {
  const value = String(identifier ?? '').trim();
  if (!value) return null;
  if (UUID_RE.test(value)) return { uuid: value };
  if (/^\d+$/.test(value)) return { id: Number.parseInt(value, 10) };
  return { slug: value.toLowerCase() };
};

export const getInvitationIdentifier = (payload = {}, query = {}) =>
  payload.invitation_uuid
  ?? payload.invitationUuid
  ?? payload.invitation_id
  ?? payload.invitationId
  ?? payload.uuid
  ?? payload.slug
  ?? query.invitation_uuid
  ?? query.invitationUuid
  ?? query.invitation_id
  ?? query.invitationId
  ?? query.uuid
  ?? query.id
  ?? query.slug;

export const findInvitationByIdentifier = async (identifier) => {
  const where = identifierToWhere(identifier);
  if (!where) throw validationError('invitation.identifier.required');

  const invitation = await Invitation.findOne({ where });
  if (!invitation) throw notFound('invitation.not.found');
  return invitation;
};

const canSubmitToInvitation = (invitation, actor) => {
  if (invitation.status === 'published') return true;
  if (!actor) return false;
  if (isAdminActor(actor)) return true;
  return invitation.user_uuid === actor.uuid || invitation.user_id === actor.id;
};

const ensureSubmissionAccess = (invitation, actor) => {
  if (!canSubmitToInvitation(invitation, actor)) {
    throw notFound('invitation.not.found');
  }
};

const normalizeGuestName = (value) => normalizeString(value, 255) || 'Khách';

const normalizeGuestCount = (value) => {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return 1;
  return Math.min(parsed, 10000);
};

const normalizeRsvpStatusInput = (payload = {}) => {
  const raw = payload.status
    ?? payload.attendance
    ?? payload.attending
    ?? payload.participation;

  if (raw === undefined || raw === null || raw === '') return 'attending';
  return normalizeRsvpStatus(raw);
};

const serializeWish = (wish) => {
  const plain = wish?.get ? wish.get({ plain: true }) : wish;
  if (!plain) return null;

  return {
    id: plain.id,
    uuid: plain.uuid,
    invitation_id: plain.invitation_id ?? null,
    invitation_uuid: plain.invitation_uuid ?? null,
    guest_name: plain.guest_name || 'Khách',
    phone: plain.phone ?? null,
    email: plain.email ?? null,
    message: plain.message ?? '',
    content: plain.message ?? '',
    created_at: plain.created_at ?? plain.createdAt ?? null,
    updated_at: plain.updated_at ?? plain.updatedAt ?? null,
  };
};

const serializeRsvp = (rsvp) => {
  const plain = rsvp?.get ? rsvp.get({ plain: true }) : rsvp;
  if (!plain) return null;

  const eventTypes = parseEventTypes(plain.event_types);
  const status = normalizeRsvpStatus(plain.status);
  const numberOfGuests = Number(plain.number_of_guests) || 0;

  return {
    id: plain.id,
    uuid: plain.uuid,
    invitation_id: plain.invitation_id ?? null,
    invitation_uuid: plain.invitation_uuid ?? null,
    guest_name: plain.guest_name || 'Khách',
    phone: plain.phone ?? null,
    email: plain.email ?? null,
    number_of_guests: numberOfGuests,
    guests: numberOfGuests,
    status,
    attendance: status,
    event_types: eventTypes,
    events: eventTypes,
    message: plain.message ?? '',
    content: plain.message ?? '',
    created_at: plain.created_at ?? plain.createdAt ?? null,
    updated_at: plain.updated_at ?? plain.updatedAt ?? null,
  };
};

export const createWish = async (payload = {}, actor = null) => {
  const invitation = await findInvitationByIdentifier(getInvitationIdentifier(payload));
  ensureSubmissionAccess(invitation, actor);

  const message = normalizeString(payload.message ?? payload.content ?? payload.wish, 50000);
  if (!message) throw validationError('wish.message.required');

  const wish = await Wish.create({
    invitation_id: invitation.id,
    invitation_uuid: invitation.uuid,
    guest_name: normalizeGuestName(payload.guest_name ?? payload.name),
    phone: normalizeString(payload.phone, 30),
    email: normalizeString(payload.email, 191),
    message,
  });

  return serializeWish(wish);
};

export const createRsvp = async (payload = {}, actor = null) => {
  const invitation = await findInvitationByIdentifier(getInvitationIdentifier(payload));
  ensureSubmissionAccess(invitation, actor);

  const eventTypes = parseEventTypes(
    payload.event_types
    ?? payload.eventTypes
    ?? payload.events
    ?? payload.event_type,
  );

  const rsvp = await Rsvp.create({
    invitation_id: invitation.id,
    invitation_uuid: invitation.uuid,
    guest_name: normalizeGuestName(payload.guest_name ?? payload.name),
    phone: normalizeString(payload.phone, 30),
    email: normalizeString(payload.email, 191),
    number_of_guests: normalizeGuestCount(
      payload.number_of_guests
      ?? payload.numberOfGuests
      ?? payload.guest_count
      ?? payload.guests,
    ),
    status: normalizeRsvpStatusInput(payload),
    event_types: serializeJson(eventTypes),
    message: normalizeString(payload.message ?? payload.note ?? payload.content, 50000),
  });

  return serializeRsvp(rsvp);
};

export const getInvitationCollections = async (invitation, lockFlags = {}) => {
  const invitationId = invitation?.id;
  if (!invitationId) {
    return {
      wishes: [],
      rsvps: [],
      stats: {
        wishes: 0,
        rsvps: 0,
        total_wishes: 0,
        total_rsvps: 0,
        total_guests: 0,
      },
    };
  }

  const wishesLocked = Boolean(lockFlags.wishes_locked);
  const rsvpsLocked = Boolean(lockFlags.rsvps_locked);

  const [wishes, rsvps, wishCount, rsvpCount, totalGuests] = await Promise.all([
    wishesLocked
      ? []
      : Wish.findAll({
        where: { invitation_id: invitationId },
        order: [['created_at', 'DESC'], ['id', 'DESC']],
      }),
    rsvpsLocked
      ? []
      : Rsvp.findAll({
        where: { invitation_id: invitationId },
        order: [['created_at', 'DESC'], ['id', 'DESC']],
      }),
    Wish.count({ where: { invitation_id: invitationId } }),
    Rsvp.count({ where: { invitation_id: invitationId } }),
    Rsvp.sum('number_of_guests', { where: { invitation_id: invitationId } }),
  ]);

  return {
    wishes: wishes.map(serializeWish),
    rsvps: rsvps.map(serializeRsvp),
    stats: {
      wishes: Number(wishCount) || 0,
      rsvps: Number(rsvpCount) || 0,
      total_wishes: Number(wishCount) || 0,
      total_rsvps: Number(rsvpCount) || 0,
      total_guests: Number(totalGuests) || 0,
    },
  };
};

const buildInteractionWhere = (type, query, invitationIds) => {
  const where = {
    invitation_id: { [Op.in]: invitationIds },
  };

  if (type === 'rsvp') {
    const statuses = parseList(query.status ?? query['status[]'])
      .filter((status) => status.toLowerCase() !== 'all')
      .map((status) => normalizeRsvpStatus(status))
      .filter(Boolean);

    if (statuses.length === 1) where.status = statuses[0];
    else if (statuses.length > 1) where.status = { [Op.in]: statuses };
  }

  const keyword = normalizeString(query.keyword ?? query.search ?? query.q, 200);
  if (keyword) {
    const like = { [Op.like]: `%${keyword}%` };
    where[Op.or] = [
      { guest_name: like },
      { phone: like },
      { email: like },
      { message: like },
    ];
  }

  return where;
};

const aggregateWishes = async (where) => {
  const rows = await Wish.findAll({
    where,
    attributes: [
      'invitation_id',
      [fn('COUNT', col('id')), 'total'],
      [fn('MAX', col('created_at')), 'last_created_at'],
    ],
    group: ['invitation_id'],
    raw: true,
  });

  const groups = new Map();
  for (const row of rows) {
    const invitationId = Number(row.invitation_id);
    const total = Number(row.total) || 0;
    groups.set(invitationId, {
      total,
      last_created_at: row.last_created_at,
    });
  }
  return groups;
};

const aggregateRsvps = async (where) => {
  const rows = await Rsvp.findAll({
    where,
    attributes: [
      'invitation_id',
      'status',
      [fn('COUNT', col('id')), 'total'],
      [fn('SUM', col('number_of_guests')), 'guests'],
      [fn('MAX', col('created_at')), 'last_created_at'],
    ],
    group: ['invitation_id', 'status'],
    raw: true,
  });

  const groups = new Map();
  for (const row of rows) {
    const invitationId = Number(row.invitation_id);
    const total = Number(row.total) || 0;
    const guests = Number(row.guests) || 0;
    const status = normalizeRsvpStatus(row.status);

    const aggregate = groups.get(invitationId) || {
      total: 0,
      attending: 0,
      declined: 0,
      pending: 0,
      total_guests: 0,
      last_created_at: null,
    };

    aggregate.total += total;
    aggregate.total_guests += guests;
    aggregate[status] += total;

    const rowDate = row.last_created_at ? new Date(row.last_created_at) : null;
    const currentDate = aggregate.last_created_at
      ? new Date(aggregate.last_created_at)
      : null;
    if (rowDate && (!currentDate || rowDate.getTime() > currentDate.getTime())) {
      aggregate.last_created_at = rowDate;
    }

    groups.set(invitationId, aggregate);
  }

  return groups;
};

const buildInvitationListWhere = (query, actor, permission) => {
  const where = buildInvitationAccessWhere(actor, permission);
  const identifier = getInvitationIdentifier({}, query);

  if (identifier) {
    const identifierWhere = identifierToWhere(identifier);
    if (!identifierWhere) throw validationError('invitation.identifier.required');
    Object.assign(where, identifierWhere);
  }

  if (hasPermission(actor, permission) && (query.user_uuid || query.owner_uuid)) {
    where.user_uuid = query.user_uuid || query.owner_uuid;
  }

  return where;
};

const toTimestamp = (value) => {
  if (!value) return 0;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : 0;
};

const buildAdminGroups = async (type, query = {}, actor = null) => {
  if (!actor) throw forbidden('forbidden');

  const permission = type === 'rsvp'
    ? PERMISSIONS.RSVP_VIEW_ALL
    : PERMISSIONS.WISHES_VIEW_ALL;
  const range = resolveRange(query, { defaultLimit: 10, maxLimit: MAX_LIMIT });

  const invitations = await Invitation.findAll({
    where: buildInvitationListWhere(query, actor, permission),
    attributes: ['id', 'uuid', 'title', 'slug', 'thumbnail_url', 'user_id', 'user_uuid'],
  });

  const invitationIds = invitations.map((invitation) => invitation.id);
  const invitationMap = new Map(invitations.map((invitation) => [invitation.id, invitation]));

  if (invitationIds.length === 0) {
    return {
      groups: [],
      stats: type === 'rsvp'
        ? {
          total_invitations: 0,
          total_rsvp: 0,
          total_rsvps: 0,
          attending: 0,
          declined: 0,
          pending: 0,
          total_guests: 0,
          summary: { total: 0, attending: 0, declined: 0, pending: 0, total_guests: 0 },
        }
        : {
          total_invitations: 0,
          total_wishes: 0,
          wishes: 0,
        },
      pagination: buildRangePagination({
        page: range.page,
        limit: range.limit,
        total: 0,
        from: range.from,
        to: range.to,
      }),
    };
  }

  const interactionWhere = buildInteractionWhere(type, query, invitationIds);
  const aggregateMap = type === 'rsvp'
    ? await aggregateRsvps(interactionWhere)
    : await aggregateWishes(interactionWhere);

  const groups = [];
  for (const [invitationId, aggregate] of aggregateMap.entries()) {
    const invitation = invitationMap.get(invitationId);
    if (!invitation) continue;

    const summary = type === 'rsvp'
      ? {
        total: aggregate.total,
        attending: aggregate.attending,
        declined: aggregate.declined,
        pending: aggregate.pending,
        total_guests: aggregate.total_guests,
      }
      : { total: aggregate.total };

    groups.push({
      group_key: invitation.uuid,
      invitation_uuid: invitation.uuid,
      invitation_id: invitation.id,
      title: invitation.title,
      slug: invitation.slug,
      thumbnail_url: invitation.thumbnail_url || null,
      total_rsvps: type === 'rsvp' ? aggregate.total : 0,
      total_wishes: type === 'wish' ? aggregate.total : 0,
      summary,
      last_created_at: aggregate.last_created_at
        ? new Date(aggregate.last_created_at).toISOString()
        : null,
    });
  }

  groups.sort((left, right) =>
    toTimestamp(right.last_created_at) - toTimestamp(left.last_created_at)
    || String(left.title || '').localeCompare(String(right.title || '')),
  );

  const total = groups.length;
  const pageGroups = groups.slice(range.offset, range.offset + range.limit);
  const pageIds = pageGroups.map((group) => group.invitation_id);
  const rows = pageIds.length > 0
    ? await (type === 'rsvp' ? Rsvp : Wish).findAll({
      where: { ...interactionWhere, invitation_id: { [Op.in]: pageIds } },
      order: [['created_at', 'DESC'], ['id', 'DESC']],
    })
    : [];

  const rowsByInvitation = new Map();
  for (const row of rows) {
    const key = Number(row.invitation_id);
    const list = rowsByInvitation.get(key) || [];
    list.push(type === 'rsvp' ? serializeRsvp(row) : serializeWish(row));
    rowsByInvitation.set(key, list);
  }

  for (const group of pageGroups) {
    const items = rowsByInvitation.get(group.invitation_id) || [];
    if (type === 'rsvp') group.rsvps = items;
    else group.wishes = items;
  }

  let stats;
  if (type === 'rsvp') {
    const totals = Array.from(aggregateMap.values()).reduce(
      (result, aggregate) => ({
        total: result.total + aggregate.total,
        attending: result.attending + aggregate.attending,
        declined: result.declined + aggregate.declined,
        pending: result.pending + aggregate.pending,
        total_guests: result.total_guests + aggregate.total_guests,
      }),
      { total: 0, attending: 0, declined: 0, pending: 0, total_guests: 0 },
    );

    stats = {
      total_invitations: groups.length,
      total_rsvp: totals.total,
      total_rsvps: totals.total,
      attending: totals.attending,
      declined: totals.declined,
      pending: totals.pending,
      total_guests: totals.total_guests,
      summary: totals,
    };
  } else {
    const totalWishes = Array.from(aggregateMap.values()).reduce(
      (sum, aggregate) => sum + aggregate.total,
      0,
    );
    stats = {
      total_invitations: groups.length,
      total_wishes: totalWishes,
      wishes: totalWishes,
    };
  }

  return {
    groups: pageGroups,
    stats,
    pagination: buildRangePagination({
      page: range.page,
      limit: range.limit,
      total,
      from: range.from,
      to: range.to,
    }),
  };
};

export const listRsvpAdmin = (query = {}, actor = null) =>
  buildAdminGroups('rsvp', query, actor);

export const listWishesAdmin = (query = {}, actor = null) =>
  buildAdminGroups('wish', query, actor);

const deleteAdminInteractions = async (type, payload = {}, actor = null) => {
  if (!actor) throw forbidden('forbidden');

  const permission = type === 'rsvp'
    ? PERMISSIONS.RSVP_DELETE_ALL
    : PERMISSIONS.WISHES_DELETE_ALL;
  const uuids = parseList(payload.uuids ?? payload.ids ?? payload.uuid ?? payload.id);
  if (uuids.length === 0) throw validationError('uuid.required');

  const where = { uuid: { [Op.in]: uuids } };

  if (!hasPermission(actor, permission)) {
    const invitations = await Invitation.findAll({
      where: buildInvitationAccessWhere(actor, permission),
      attributes: ['id'],
    });
    const invitationIds = invitations.map((invitation) => invitation.id);
    if (invitationIds.length === 0) return { deleted: 0, uuids };
    where.invitation_id = { [Op.in]: invitationIds };
  }

  const deleted = await (type === 'rsvp' ? Rsvp : Wish).destroy({ where });
  return { deleted, uuids };
};

export const deleteRsvpAdmin = (payload = {}, actor = null) =>
  deleteAdminInteractions('rsvp', payload, actor);

export const deleteWishesAdmin = (payload = {}, actor = null) =>
  deleteAdminInteractions('wish', payload, actor);

export default {
  createWish,
  createRsvp,
  getInvitationCollections,
  listRsvpAdmin,
  listWishesAdmin,
  deleteRsvpAdmin,
  deleteWishesAdmin,
};
