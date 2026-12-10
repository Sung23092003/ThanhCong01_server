import { Op } from 'sequelize';
import crypto from 'node:crypto';
import env from '../config/env.js';
import Invitation from '../models/invitation.model.js';
import InvitationGuestList from '../models/invitationGuestList.model.js';
import {
  notFound,
  forbidden,
  validationError,
} from '../utils/errors.js';
import { slugify, buildUniqueSuffix } from '../utils/slug.js';

const GUEST_LIST_STATUSES = ['active', 'disabled'];

const getRoleSlugs = (actor) =>
  (Array.isArray(actor?.roles) ? actor.roles : [])
    .map((role) => (typeof role === 'string' ? role : role?.slug))
    .filter(Boolean)
    .map((slug) => String(slug).toLowerCase());

const isAdminActor = (actor) => {
  if (!actor) return false;
  const roles = getRoleSlugs(actor);
  return roles.includes('admin') || roles.includes('super-admin') || roles.includes('super_admin');
};

const isPublished = (invitation) => {
  const status = String(invitation?.status || '').toLowerCase();
  return status === 'published' || status === 'public';
};

const canManageInvitation = (invitation, actor) => {
  if (!actor) return false;
  if (isAdminActor(actor)) return true;
  if (invitation?.user_uuid && actor.uuid && invitation.user_uuid === actor.uuid) return true;
  if (invitation?.user_id && actor.id && Number(invitation.user_id) === Number(actor.id)) return true;
  return false;
};

const ensureManageAccess = (invitation, actor) => {
  if (!actor) throw forbidden('forbidden');
  if (!canManageInvitation(invitation, actor)) throw forbidden('guest_list.forbidden');
};

const findInvitation = async (identifier, { includeDeleted = false } = {}) => {
  const raw = String(identifier ?? '').trim();
  if (!raw) return null;
  let where;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(raw)) {
    where = { uuid: raw };
  } else if (/^\d+$/.test(raw)) {
    where = { id: Number(raw) };
  } else {
    where = { slug: raw.toLowerCase() };
  }
  return Invitation.findOne({ where, paranoid: !includeDeleted });
};

const getInvitationForManage = async (identifier, actor) => {
  const invitation = await findInvitation(identifier);
  if (!invitation) throw notFound('invitation.not.found');
  ensureManageAccess(invitation, actor);
  return invitation;
};

const normalizeStatus = (value) => {
  const s = String(value ?? '').trim().toLowerCase();
  return GUEST_LIST_STATUSES.includes(s) ? s : 'active';
};

const toBoolean = (value) => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  return ['true', '1', 'yes', 'on', 'active', 'enabled'].includes(
    String(value ?? '').trim().toLowerCase(),
  );
};

const buildShareUrl = (invitationSlug, listSlug) => {
  if (!invitationSlug || !listSlug) return '';
  try {
    const base = new URL(env.frontendUrl || 'http://localhost:3000');
    const hostname = base.hostname.toLowerCase();
    const isLocal =
      hostname.includes('localhost') ||
      hostname.includes('127.0.0.1') ||
      hostname.endsWith('.local');
    const host = isLocal
      ? `${invitationSlug}.${hostname}`
      : `${invitationSlug}.${hostname}`;
    return `${base.protocol}//${host}${base.port ? `:${base.port}` : ''}/${listSlug}`;
  } catch (_) {
    return `/${listSlug}`;
  }
};

const serializeGuestList = (row, invitation = null) => {
  if (!row) return null;
  const invSlug = invitation?.slug || row.invitation?.slug || null;
  const status = normalizeStatus(row.status);
  return {
    id: row.id,
    uuid: row.uuid,
    invitation_id: row.invitation_id,
    invitation_uuid: row.invitation_uuid || invitation?.uuid || null,
    invitation_slug: invSlug,
    name: row.name,
    slug: row.slug,
    share_path: `/${row.slug}`,
    share_url: buildShareUrl(invSlug, row.slug),
    status,
    created_at: row.created_at,
    updated_at: row.updated_at,
    deleted_at: row.deleted_at || null,
  };
};

const ensureUniqueSlug = async (invitationId, name, excludeId = null) => {
  const base = slugify(name || '', 'guest-list') || 'guest-list';
  let candidate = base;
  let attempt = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const where = { invitation_id: invitationId, slug: candidate };
    if (excludeId) where.id = { [Op.ne]: excludeId };
    const exists = await InvitationGuestList.findOne({ where, paranoid: false });
    if (!exists) return candidate;
    attempt += 1;
    candidate = buildUniqueSuffix(base, attempt);
  }
};

const findListByUuid = async (uuid, actor) => {
  const row = await InvitationGuestList.findOne({
    where: { uuid },
    include: [{ model: Invitation, as: 'invitation' }],
  });
  if (!row) throw notFound('guest_list.not.found');
  const invitation = row.invitation;
  if (!invitation) throw notFound('invitation.not.found');
  if (actor) ensureManageAccess(invitation, actor);
  return { row, invitation };
};

export const listGuestLists = async (identifier, actor) => {
  const invitation = await getInvitationForManage(identifier, actor);
  const rows = await InvitationGuestList.findAll({
    where: { invitation_id: invitation.id },
    order: [['created_at', 'ASC']],
  });
  return {
    invitation,
    guestLists: rows.map((row) => serializeGuestList(row, invitation)),
  };
};

export const getGuestList = async (uuid, actor) => {
  const { row, invitation } = await findListByUuid(uuid, actor);
  return {
    guestList: serializeGuestList(row, invitation),
    invitation,
  };
};

export const createGuestList = async (identifier, payload = {}, actor) => {
  const name = String(payload.name || '').trim();
  if (!name) throw validationError('guest_list.name.required');

  const invitation = await getInvitationForManage(identifier, actor);
  if (!isPublished(invitation)) {
    throw validationError('guest_list.invitation.not_published');
  }

  const slug = await ensureUniqueSlug(invitation.id, payload.slug || name);
  const row = await InvitationGuestList.create({
    invitation_id: invitation.id,
    invitation_uuid: invitation.uuid,
    user_id: actor?.id ?? invitation.user_id ?? null,
    user_uuid: actor?.uuid ?? invitation.user_uuid ?? null,
    name,
    slug,
    share_token: crypto.randomBytes(24).toString('hex'),
    status: 'active',
  });

  return {
    guestList: serializeGuestList(row, invitation),
    invitation,
  };
};

export const updateGuestList = async (uuid, payload = {}, actor) => {
  const { row, invitation } = await findListByUuid(uuid, actor);
  const updates = {};

  if (payload.name !== undefined) {
    const name = String(payload.name || '').trim();
    if (!name) throw validationError('guest_list.name.required');
    updates.name = name;
    // Giữ nguyên slug để không làm hỏng đường dẫn đã chia sẻ.
  }
  if (payload.slug !== undefined) {
    const requested = slugify(payload.slug || '');
    if (requested) {
      updates.slug = await ensureUniqueSlug(invitation.id, requested, row.id);
    }
  }

  if (Object.keys(updates).length) await row.update(updates);
  return {
    guestList: serializeGuestList(row, invitation),
    invitation,
  };
};

export const updateGuestListStatus = async (uuid, payload = {}, actor) => {
  const { row, invitation } = await findListByUuid(uuid, actor);
  let status;
  if (payload.status !== undefined) status = normalizeStatus(payload.status);
  else if (payload.active !== undefined) status = toBoolean(payload.active) ? 'active' : 'disabled';
  else throw validationError('guest_list.status.required');

  await row.update({ status });
  return {
    guestList: serializeGuestList(row, invitation),
    invitation,
  };
};

export const deleteGuestList = async (uuid, actor) => {
  const { row, invitation } = await findListByUuid(uuid, actor);
  const guestList = serializeGuestList(row, invitation);
  await row.destroy(); // soft delete (paranoid)
  return { guestList, invitation };
};

// Endpoint công khai: xác định thiệp + danh sách hợp lệ để render chung HTML.
export const resolvePublicGuestList = async (query = {}) => {
  const invitationSlug = String(
    query.invitation || query.invitation_slug || query.invitationSlug || '',
  ).trim().toLowerCase();
  const listSlug = String(
    query.slug || query.guest_list_slug || query.guestListSlug || '',
  ).trim().toLowerCase();

  if (!invitationSlug || !listSlug) {
    throw validationError('guest_list.resolve.required');
  }

  const invitation = await Invitation.findOne({
    where: { slug: invitationSlug },
  });
  if (!invitation || !isPublished(invitation)) {
    throw notFound('invitation.not.found');
  }

  const row = await InvitationGuestList.findOne({
    where: {
      invitation_id: invitation.id,
      slug: listSlug,
      status: 'active',
    },
  });
  if (!row) throw notFound('guest_list.not.found');

  return {
    invitation: {
      id: invitation.id,
      uuid: invitation.uuid,
      slug: invitation.slug,
      title: invitation.title,
      status: invitation.status,
    },
    guestList: serializeGuestList(row, invitation),
  };
};

export default {
  listGuestLists,
  getGuestList,
  createGuestList,
  updateGuestList,
  updateGuestListStatus,
  deleteGuestList,
  resolvePublicGuestList,
};
