import { Op } from 'sequelize';
import env from '../config/env.js';
import Invitation from '../models/invitation.model.js';
import InvitationVersion from '../models/invitationVersion.model.js';
import Template from '../models/template.model.js';
import User from '../models/user.model.js';
import Order from '../models/order.model.js';
import { getInvitationCollections } from './guestInteraction.service.js';
import {
  AppError,
  forbidden,
  notFound,
  validationError,
} from '../utils/errors.js';
import { buildRangePagination, resolveRange } from '../utils/pagination.js';
import { slugify } from '../utils/slug.js';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_LIMIT = 5000;

const HEAVY_FIELDS = [
  'html_content',
  'design_data',
  'image_data',
  'custom_field_data',
  'map_data',
  'date_field_data',
  'music_data',
  'wishes_password',
  'rsvp_password',
];

const SNAPSHOT_FIELDS = [
  'title',
  'slug',
  'description',
  'meta_description',
  'thumbnail_url',
  'html_content',
  'design_data',
  'image_data',
  'custom_field_data',
  'map_data',
  'date_field_data',
  'music_data',
  'music_url',
  'music_autoplay',
  'groom_name',
  'bride_name',
  'event_date',
  'event_time',
  'event_location',
  'event_address',
  'open_effect',
  'fall_effect',
  'fall_custom_icons',
  'envelope_template',
  'event_visibility',
  'visibility',
  'wishes_password',
  'rsvp_password',
  'wishes_visibility',
  'rsvp_visibility',
  'gift_visibility',
  'status',
  'is_premium',
  'template_id',
  'template_type',
];

const USER_INCLUDE = {
  model: User,
  as: 'user',
  required: false,
  attributes: [
    'id',
    'uuid',
    'user_name',
    'email',
    'phone_number',
    'full_name',
    'first_name',
    'last_name',
    'avatar_url',
  ],
};

const TEMPLATE_INCLUDE = {
  model: Template,
  as: 'template',
  required: false,
  attributes: [
    'id',
    'uuid',
    'name',
    'slug',
    'thumbnail_url',
    'template_type',
    'is_premium',
    'price',
    'created_by_uuid',
    'category_id',
  ],
};

const toBoolean = (value, fallback = false) => {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  return ['1', 'true', 'yes', 'on', 'active', 'published', 'enabled'].includes(
    String(value).trim().toLowerCase(),
  );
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

const serializeJsonField = (value) => {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
};

const parseFallIcons = (value) => {
  if (value === undefined || value === null || value === '') return [];
  if (Array.isArray(value)) return value.map((item) => String(item)).filter(Boolean);
  const parsed = safeJsonParse(value, null);
  if (Array.isArray(parsed)) return parsed.map((item) => String(item)).filter(Boolean);
  if (typeof value === 'string') {
    return value
      .split('|')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
};

const normalizeString = (value, max = 1000) => {
  if (value === undefined || value === null) return null;
  const result = String(value).trim();
  if (!result) return null;
  return result.slice(0, max);
};

const normalizeDateOnly = (value) => {
  if (value === undefined || value === null || value === '') return null;
  const result = String(value).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(result) ? result : null;
};

const normalizeStatus = (value, fallback = null) => {
  if (value === undefined || value === null || value === '') return fallback;
  return String(value).trim().toLowerCase() || fallback;
};

const normalizeVisibility = (value, fallback = null) => {
  if (value === undefined || value === null || value === '') return fallback;
  return String(value).trim().toLowerCase() || fallback;
};

const toPositiveInt = (value) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

const parseList = (value) => {
  if (value === undefined || value === null || value === '') return [];
  const values = Array.isArray(value) ? value : String(value).split(',');
  return values
    .flatMap((item) => (Array.isArray(item) ? item : String(item).split(',')))
    .map((item) => String(item).trim())
    .filter(Boolean);
};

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

const getOwnerUuid = (invitation) =>
  invitation?.user_uuid || invitation?.user?.uuid || null;

const canAccessInvitation = (invitation, actor, { write = false } = {}) => {
  if (!invitation) return false;
  if (isAdminActor(actor)) return true;
  if (!actor) return !write && invitation.status === 'published';
  const ownerUuid = getOwnerUuid(invitation);
  if (ownerUuid && ownerUuid === actor.uuid) return true;
  if (!write && invitation.status === 'published') return true;
  return false;
};

const ensureReadAccess = (invitation, actor) => {
  if (!canAccessInvitation(invitation, actor)) {
    throw notFound('invitation.not.found');
  }
};

const ensureWriteAccess = (invitation, actor) => {
  if (!actor) throw forbidden('forbidden');
  if (!canAccessInvitation(invitation, actor, { write: true })) {
    throw forbidden('forbidden');
  }
};

// ── Cổng thanh toán mẫu thu phí khi xuất bản ────────────────────────────────
// Frontend editor chờ đúng msg này (kèm `slug` của template) để mở luồng
// mua mẫu — xem PURCHASE_TEMPLATE_REQUIRED_ERROR trong useInvitationActions.
const PURCHASE_TEMPLATE_REQUIRED_MSG =
  'you.need.to.purchase.the.template.before.publishing.';

const hasPaidTemplateOrder = async (actor, templateId) => {
  if (!templateId || (!actor?.id && !actor?.uuid)) return false;

  const userClauses = [];
  if (actor.id) userClauses.push({ user_id: actor.id });
  if (actor.uuid) userClauses.push({ user_uuid: actor.uuid });

  const order = await Order.findOne({
    where: {
      [Op.and]: [
        { template_id: templateId },
        { status: { [Op.notIn]: ['refunded', 'cancelled', 'failed'] } },
        { [Op.or]: [{ status: 'paid' }, { payment_status: 'paid' }] },
        { [Op.or]: userClauses },
      ],
    },
    attributes: ['id'],
  });
  return Boolean(order);
};

const assertCanPublishPremiumTemplate = async ({ actor, template, invitationIsPremium = false } = {}) => {
  const tpl = template?.get ? template.get({ plain: true }) : template;
  const isPremium = tpl ? Boolean(tpl.is_premium) : Boolean(invitationIsPremium);
  const price = tpl ? Number(tpl.price) || 0 : 0;
  if (!isPremium || price <= 0) return;
  if (!actor) return;
  if (isAdminActor(actor)) return;
  if (
    tpl?.created_by_uuid &&
    actor.uuid &&
    String(tpl.created_by_uuid) === String(actor.uuid)
  ) {
    return;
  }
  if (await hasPaidTemplateOrder(actor, tpl.id)) return;

  throw new AppError(PURCHASE_TEMPLATE_REQUIRED_MSG, 402, {
    msg: PURCHASE_TEMPLATE_REQUIRED_MSG,
    slug: tpl?.slug || null,
  });
};

const ownerDisplayName = (actor) => {
  if (!actor) return null;
  const fullName = actor.full_name
    || [actor.first_name, actor.last_name].filter(Boolean).join(' ')
    || actor.user_name
    || actor.email;
  return fullName || null;
};

const lockOwnerPayload = (invitation) => {
  if (!invitation?.locked_by_user_uuid) return null;
  return {
    id: invitation.locked_by_user_uuid,
    uuid: invitation.locked_by_user_uuid,
    user_uuid: invitation.locked_by_user_uuid,
    name: invitation.locked_by_name || invitation.locked_by_user_uuid,
  };
};

const buildLockedError = (invitation) =>
  new AppError('invitation.locked_by_other', 423, {
    msg: 'invitation.locked_by_other',
    owner: lockOwnerPayload(invitation),
    details: {
      locked_at: invitation.locked_at,
      expires_at: invitation.lock_expires_at,
      editor_id: invitation.lock_editor_id,
    },
  });

const isLockActive = (invitation) => {
  if (!invitation?.locked_by_user_uuid) return false;
  const expiresAt = invitation.lock_expires_at
    ? new Date(invitation.lock_expires_at).getTime()
    : 0;
  return Number.isFinite(expiresAt) && expiresAt > Date.now();
};

const clearExpiredLock = async (invitation) => {
  if (!invitation?.locked_by_user_uuid || isLockActive(invitation)) return;
  await invitation.update({
    locked_by_user_uuid: null,
    locked_by_name: null,
    lock_editor_id: null,
    locked_at: null,
    lock_expires_at: null,
  });
};

const identifierToWhere = (identifier) => {
  const value = String(identifier ?? '').trim();
  if (!value) return null;
  if (UUID_RE.test(value)) return { uuid: value };
  if (/^\d+$/.test(value)) return { id: Number.parseInt(value, 10) };
  return { slug: value.toLowerCase() };
};

const getIdentifierFromQuery = (query = {}) =>
  query.uuid ?? query.id ?? query.invitation_id ?? query.invitationId ?? query.slug;

const findInvitationByIdentifier = async (identifier, options = {}) => {
  const where = identifierToWhere(identifier);
  if (!where) throw validationError('invitation.identifier.required');

  const invitation = await Invitation.findOne({
    where,
    include: [USER_INCLUDE, TEMPLATE_INCLUDE],
    paranoid: options.paranoid ?? true,
  });

  if (!invitation) throw notFound('invitation.not.found');
  return invitation;
};

const findTemplateByIdentifier = async (identifier) => {
  const where = identifierToWhere(identifier);
  if (!where) return null;
  return Template.findOne({ where });
};

const resolveOwner = async (payload, actor) => {
  if (isAdminActor(actor) && (payload?.user_uuid || payload?.user_id)) {
    const where = payload.user_uuid
      ? { uuid: String(payload.user_uuid) }
      : { id: toPositiveInt(payload.user_id) };
    if (!where.uuid && !where.id) throw validationError('user.not.found');
    const user = await User.findOne({ where, paranoid: false });
    if (!user) throw validationError('user.not.found');
    return user;
  }
  return actor;
};

const ensureUniqueSlug = async (candidate, excludeId = null) => {
  let base = slugify(candidate || '', '');
  if (!base) base = `invitation-${Date.now()}`;

  for (let attempt = 0; attempt < 200; attempt += 1) {
    const slug = attempt === 0 ? base : `${base}-${attempt}`;
    const existing = await Invitation.findOne({
      where: { slug },
      attributes: ['id'],
      paranoid: false,
    });
    if (!existing || (excludeId && existing.id === excludeId)) return slug;
  }

  return `${base}-${Date.now()}`;
};

const getStatusFilters = (query = {}) => {
  const raw = query['status[]'] ?? query.status ?? query.statuses;
  return parseList(raw)
    .map((status) => normalizeStatus(status))
    .filter(Boolean);
};

const getCategoryFilters = (query = {}) => {
  const raw = query['category_id[]'] ?? query.category_id ?? query.categoryId;
  return parseList(raw)
    .map((value) => toPositiveInt(value))
    .filter(Boolean);
};

const resolveSort = (query = {}) => {
  const raw = String(
    query.sort_by ?? query.sortBy ?? query.sort ?? 'updated_at',
  )
    .trim()
    .toLowerCase();
  const aliases = {
    created: 'created_at',
    createdat: 'created_at',
    updated: 'updated_at',
    updatedat: 'updated_at',
    name: 'title',
    newest: 'id',
    latest: 'id',
    views: 'views_count',
    view: 'views_count',
    date: 'event_date',
  };
  const sortBy = aliases[raw] || raw;
  const allowed = new Set([
    'id',
    'title',
    'slug',
    'status',
    'visibility',
    'views_count',
    'event_date',
    'created_at',
    'updated_at',
    'published_at',
  ]);
  const sortOrder = String(query.sort_order ?? query.sort_dir ?? query.order ?? 'desc')
    .trim()
    .toLowerCase() === 'asc'
    ? 'ASC'
    : 'DESC';

  return {
    sortBy: allowed.has(sortBy) ? sortBy : 'updated_at',
    sortOrder,
  };
};

const buildOrder = (query) => {
  const { sortBy, sortOrder } = resolveSort(query);
  if (sortBy === 'title') {
    return [
      ['title', sortOrder],
      ['id', 'DESC'],
    ];
  }
  return [
    [sortBy, sortOrder],
    ['id', 'DESC'],
  ];
};

const resolvePasswordFlags = (invitation, query = {}) => {
  const wishesProvided =
    query.passwordWishes
    ?? query.wishesPassword
    ?? query.wishes_password
    ?? query.password_wishes;
  const rsvpProvided =
    query.passwordRsvp
    ?? query.rsvpPassword
    ?? query.rsvp_password
    ?? query.password_rsvp;

  const wishesNeedsPassword =
    Boolean(invitation?.wishes_password)
    || String(invitation?.wishes_visibility || '').toLowerCase() === 'password';
  const rsvpNeedsPassword =
    Boolean(invitation?.rsvp_password)
    || String(invitation?.rsvp_visibility || '').toLowerCase() === 'password';

  const wishesMatches = Boolean(
    wishesProvided
    && invitation?.wishes_password
    && String(wishesProvided) === String(invitation.wishes_password),
  );
  const rsvpMatches = Boolean(
    rsvpProvided
    && invitation?.rsvp_password
    && String(rsvpProvided) === String(invitation.rsvp_password),
  );

  return {
    wishes_locked: wishesNeedsPassword && !wishesMatches,
    rsvps_locked: rsvpNeedsPassword && !rsvpMatches,
  };
};

const serializeInvitation = (invitation, options = {}) => {
  const plain = invitation?.get ? invitation.get({ plain: true }) : invitation;
  if (!plain) return null;

  const user = plain.user || null;
  const template = plain.template || null;
  const ownerUuid = plain.user_uuid || user?.uuid || null;
  const fullName = user?.full_name
    || [user?.first_name, user?.last_name].filter(Boolean).join(' ')
    || null;

  const data = {
    id: plain.id,
    uuid: plain.uuid,
    user_id: plain.user_id ?? null,
    user_uuid: ownerUuid,
    owner_uuid: ownerUuid,
    full_name: fullName,
    user_name: user?.user_name || null,
    email: user?.email || null,
    phone_number: user?.phone_number || null,
    avatar_url: user?.avatar_url || null,
    template_id: plain.template_id ?? null,
    template_uuid: template?.uuid || null,
    template_name: template?.name || null,
    template_slug: template?.slug || null,
    template_type: plain.template_type || template?.template_type || 'html',
    template_thumbnail: template?.thumbnail_url || null,
    title: plain.title,
    slug: plain.slug,
    description: plain.description ?? null,
    meta_description: plain.meta_description ?? null,
    thumbnail_url: plain.thumbnail_url || template?.thumbnail_url || null,
    status: plain.status,
    visibility: plain.visibility,
    is_premium: Boolean(plain.is_premium),
    groom_name: plain.groom_name ?? null,
    bride_name: plain.bride_name ?? null,
    event_date: plain.event_date ?? null,
    event_time: plain.event_time ?? null,
    event_location: plain.event_location ?? null,
    event_address: plain.event_address ?? null,
    open_effect: plain.open_effect ?? null,
    fall_effect: plain.fall_effect ?? null,
    envelope_template: plain.envelope_template ?? null,
    wishes_visibility: plain.wishes_visibility ?? null,
    rsvp_visibility: plain.rsvp_visibility ?? null,
    gift_visibility: plain.gift_visibility ?? null,
    music_url: plain.music_url ?? null,
    music_autoplay: Boolean(plain.music_autoplay),
    views_count: Number(plain.views_count || 0),
    published_at: plain.published_at ?? null,
    created_at: plain.created_at ?? plain.createdAt ?? null,
    updated_at: plain.updated_at ?? plain.updatedAt ?? null,
    deleted_at: plain.deleted_at ?? plain.deletedAt ?? null,
  };

  if (options.includeContent) {
    data.html_content = plain.html_content ?? null;
    data.design_data = safeJsonParse(plain.design_data, null);
    data.designData = data.design_data;
    data.image_data = plain.image_data ?? null;
    data.custom_field_data = plain.custom_field_data ?? null;
    data.map_data = plain.map_data ?? null;
    data.date_field_data = plain.date_field_data ?? null;
    data.music_data = plain.music_data ?? null;
    data.event_visibility = safeJsonParse(plain.event_visibility, null);
    data.fall_custom_icons = parseFallIcons(plain.fall_custom_icons);
    data.fall_custom_icon = data.fall_custom_icons;
  }

  if (options.includeSecrets) {
    data.wishes_password = plain.wishes_password ?? '';
    data.rsvp_password = plain.rsvp_password ?? '';
  }

  if (options.lockFlags) {
    data.wishes_locked = Boolean(options.lockFlags.wishes_locked);
    data.rsvps_locked = Boolean(options.lockFlags.rsvps_locked);
    data.rsvp_locked = data.rsvps_locked;
  }

  return data;
};

const buildSnapshot = (invitation) => {
  const plain = invitation?.get ? invitation.get({ plain: true }) : invitation;
  const snapshot = {};
  for (const field of SNAPSHOT_FIELDS) {
    snapshot[field] = plain?.[field] ?? null;
  }
  return JSON.stringify(snapshot);
};

const createVersion = async (invitation, actor, note = 'update') => {
  const lastVersion = await InvitationVersion.findOne({
    where: { invitation_id: invitation.id },
    attributes: ['version_number'],
    order: [['version_number', 'DESC']],
  });

  const versionNumber = Number(lastVersion?.version_number || 0) + 1;
  const plain = invitation.get ? invitation.get({ plain: true }) : invitation;

  return InvitationVersion.create({
    invitation_id: invitation.id,
    version_number: versionNumber,
    title: plain.title,
    slug: plain.slug,
    status: plain.status,
    snapshot: buildSnapshot(invitation),
    note,
    created_by_uuid: actor?.uuid || null,
  });
};

const serializeVersion = (version, { includeContent = false } = {}) => {
  const plain = version?.get ? version.get({ plain: true }) : version;
  const snapshot = safeJsonParse(plain.snapshot, {}) || {};
  const data = {
    id: plain.id,
    invitation_id: plain.invitation_id,
    version_number: plain.version_number,
    title: plain.title,
    slug: plain.slug,
    status: plain.status,
    note: plain.note,
    created_by_uuid: plain.created_by_uuid,
    created_at: plain.created_at ?? plain.createdAt ?? null,
    updated_at: plain.updated_at ?? plain.updatedAt ?? null,
  };

  if (includeContent) {
    data.html_content = snapshot.html_content ?? null;
    data.design_data = safeJsonParse(snapshot.design_data, null);
    data.designData = data.design_data;
    data.image_data = snapshot.image_data ?? null;
    data.custom_field_data = snapshot.custom_field_data ?? null;
    data.map_data = snapshot.map_data ?? null;
    data.date_field_data = snapshot.date_field_data ?? null;
    data.music_data = snapshot.music_data ?? null;
    data.event_visibility = safeJsonParse(snapshot.event_visibility, null);
    data.fall_custom_icons = parseFallIcons(snapshot.fall_custom_icons);
  }

  return data;
};

export const listInvitations = async (query = {}, options = {}) => {
  const actor = options.actor || null;
  const range = resolveRange(query, { defaultLimit: 10, maxLimit: MAX_LIMIT });
  const identifierWhere = identifierToWhere(getIdentifierFromQuery(query));
  const hasIdentifier = Boolean(identifierWhere);
  const includeContent =
    hasIdentifier || toBoolean(query.include_content, false) || toBoolean(query.with_content, false);
  const includeDeleted = toBoolean(query.include_deleted ?? query.with_deleted, false);
  const admin = isAdminActor(actor);

  const where = {};

  if (identifierWhere) {
    Object.assign(where, identifierWhere);
  }

  if (hasIdentifier) {
    if (!actor) {
      where.status = 'published';
    } else if (!admin) {
      where[Op.or] = [
        { user_uuid: actor.uuid },
        { user_id: actor.id },
        { status: 'published' },
      ];
    }
  } else if (!actor) {
    where.status = 'published';
  } else if (!admin) {
    where[Op.or] = [{ user_uuid: actor.uuid }, { user_id: actor.id }];
  }

  if (admin && (query.user_uuid || query.owner_uuid)) {
    where.user_uuid = query.user_uuid || query.owner_uuid;
  }

  const statuses = getStatusFilters(query);
  if (statuses.length > 0) {
    where.status = statuses.length === 1 ? statuses[0] : { [Op.in]: statuses };
  }

  // Public requests must never be able to read drafts by supplying a status filter.
  if (!actor) where.status = 'published';

  const templateId = toPositiveInt(query.template_id ?? query.templateId);
  if (templateId) where.template_id = templateId;

  const isPremium = query.is_premium ?? query.isPremium;
  if (isPremium !== undefined && isPremium !== '') {
    where.is_premium = toBoolean(isPremium);
  }

  const visibility = normalizeVisibility(query.visibility);
  if (visibility) where.visibility = visibility;

  const keyword = normalizeString(query.keyword ?? query.search ?? query.q, 200);
  if (keyword) {
    const like = { [Op.like]: `%${keyword}%` };
    const keywordWhere = {
      [Op.or]: [
        { title: like },
        { slug: like },
        { groom_name: like },
        { bride_name: like },
        { event_location: like },
        { event_address: like },
        { description: like },
      ],
    };
    if (where[Op.or]) {
      where[Op.and] = [{ [Op.or]: where[Op.or] }, keywordWhere];
      delete where[Op.or];
    } else {
      Object.assign(where, keywordWhere);
    }
  }

  const templateInclude = { ...TEMPLATE_INCLUDE };
  const categoryIds = getCategoryFilters(query);
  if (categoryIds.length > 0) {
    templateInclude.required = true;
    templateInclude.where = {
      category_id: categoryIds.length === 1 ? categoryIds[0] : { [Op.in]: categoryIds },
    };
  }

  const findOptions = {
    where,
    include: [USER_INCLUDE, templateInclude],
    distinct: true,
    offset: range.offset,
    limit: range.limit,
    order: buildOrder(query),
    paranoid: !includeDeleted,
  };

  if (!includeContent) {
    findOptions.attributes = { exclude: HEAVY_FIELDS };
  }

  const { rows, count } = await Invitation.findAndCountAll(findOptions);

  const invitations = rows.map((invitation) => {
    const lockFlags = hasIdentifier
      ? resolvePasswordFlags(invitation, query)
      : null;
    return serializeInvitation(invitation, {
      includeContent,
      includeSecrets: includeContent && canAccessInvitation(invitation, actor, { write: true }),
      lockFlags,
    });
  });

  return {
    invitations,
    pagination: buildRangePagination({
      page: range.page,
      limit: range.limit,
      total: count,
      from: range.from,
      to: range.to,
    }),
  };
};

export const getInvitation = async (identifier, options = {}) => {
  const invitation = await findInvitationByIdentifier(identifier);
  ensureReadAccess(invitation, options.actor);
  const lockFlags = options.lockFlags
    ?? resolvePasswordFlags(invitation, options.query || {});

  return serializeInvitation(invitation, {
    includeContent: true,
    includeSecrets: canAccessInvitation(invitation, options.actor, { write: true }),
    lockFlags,
  });
};

export const createInvitation = async (payload = {}, actor) => {
  if (!actor) throw forbidden('forbidden');

  const owner = await resolveOwner(payload, actor);
  let template = null;
  if (payload.template_id !== undefined && payload.template_id !== null && payload.template_id !== '') {
    template = await findTemplateByIdentifier(payload.template_id);
    if (!template) throw notFound('template.not.found');
  }

  const title = normalizeString(payload.title, 255) || template?.name || 'Thiệp mời';
  const slug = await ensureUniqueSlug(payload.slug || title);
  const status = normalizeStatus(payload.status, 'draft') || 'draft';
  const visibility = normalizeVisibility(payload.visibility, 'private') || 'private';
  const now = new Date();

  // Tạo trực tiếp ở trạng thái published với mẫu thu phí chưa mua -> chặn
  // (draft thì cho phép, cổng thanh toán nằm ở bước xuất bản).
  if (status === 'published') {
    await assertCanPublishPremiumTemplate({
      actor: owner,
      template,
      invitationIsPremium: Boolean(template?.is_premium),
    });
  }

  const designData =
    payload.design_data !== undefined
      ? payload.design_data
      : payload.designData !== undefined
        ? payload.designData
        : template?.design_data;

  const invitation = await Invitation.create({
    user_id: owner.id,
    user_uuid: owner.uuid,
    template_id: template?.id ?? null,
    template_type:
      normalizeString(payload.template_type, 30)
      || template?.template_type
      || 'html',
    title,
    slug,
    description: payload.description ?? null,
    meta_description: payload.meta_description ?? null,
    thumbnail_url:
      payload.thumbnail_url !== undefined
        ? payload.thumbnail_url
        : template?.thumbnail_url ?? null,
    html_content:
      payload.html_content !== undefined
        ? payload.html_content
        : template?.html_template ?? null,
    design_data: serializeJsonField(designData),
    image_data: serializeJsonField(payload.image_data),
    custom_field_data: serializeJsonField(payload.custom_field_data),
    map_data: serializeJsonField(payload.map_data),
    date_field_data: serializeJsonField(payload.date_field_data),
    music_data: serializeJsonField(payload.music_data),
    music_url: payload.music_url ?? null,
    music_autoplay: toBoolean(payload.music_autoplay, false),
    groom_name: payload.groom_name ?? null,
    bride_name: payload.bride_name ?? null,
    event_date: normalizeDateOnly(payload.event_date),
    event_time: payload.event_time ?? null,
    event_location: payload.event_location ?? null,
    event_address: payload.event_address ?? null,
    open_effect: payload.open_effect ?? null,
    fall_effect: payload.fall_effect ?? null,
    fall_custom_icons: serializeJsonField(payload.fall_custom_icons),
    envelope_template: toPositiveInt(payload.envelope_template),
    event_visibility: serializeJsonField(payload.event_visibility),
    visibility,
    wishes_password: normalizeString(payload.wishes_password, 255),
    rsvp_password: normalizeString(payload.rsvp_password, 255),
    wishes_visibility: normalizeVisibility(payload.wishes_visibility),
    rsvp_visibility: normalizeVisibility(payload.rsvp_visibility),
    gift_visibility: normalizeVisibility(payload.gift_visibility, 'public') || 'public',
    status,
    is_premium:
      payload.is_premium !== undefined
        ? toBoolean(payload.is_premium)
        : Boolean(template?.is_premium),
    published_at: status === 'published' ? now : null,
    updated_by_uuid: actor.uuid,
  });

  if (template) {
    await template.increment('usage_count').catch(() => {});
  }

  await createVersion(invitation, actor, 'create');

  return serializeInvitation(
    await findInvitationByIdentifier(invitation.uuid),
    {
      includeContent: true,
      includeSecrets: true,
      lockFlags: { wishes_locked: false, rsvps_locked: false },
    },
  );
};

export const updateInvitation = async (identifier, payload = {}, actor) => {
  const invitation = await findInvitationByIdentifier(identifier);
  ensureWriteAccess(invitation, actor);

  // Cổng thanh toán mẫu thu phí: chỉ chặn khi chuyển sang published
  // (hoặc đang published mà đổi sang mẫu thu phí khác), không chặn
  // các lần lưu nháp / sửa thiệp đã publish từ trước.
  const nextStatusForGate =
    payload.status !== undefined
      ? normalizeStatus(payload.status, invitation.status) || invitation.status
      : invitation.status;
  const enteringPublished =
    nextStatusForGate === 'published' && invitation.status !== 'published';
  const switchingTemplateWhilePublished =
    invitation.status === 'published' &&
    payload.template_id !== undefined &&
    payload.template_id !== null &&
    payload.template_id !== '' &&
    String(payload.template_id) !== String(invitation.template_id);
  if (enteringPublished || switchingTemplateWhilePublished) {
    const gateTemplate =
      payload.template_id !== undefined &&
      payload.template_id !== null &&
      payload.template_id !== ''
        ? await findTemplateByIdentifier(payload.template_id)
        : invitation.template ||
          (invitation.template_id
            ? await Template.findByPk(invitation.template_id)
            : null);
    await assertCanPublishPremiumTemplate({
      actor,
      template: gateTemplate,
      invitationIsPremium: Boolean(invitation.is_premium),
    });
  }

  const data = {};

  if (payload.title !== undefined) {
    data.title = normalizeString(payload.title, 255) || invitation.title;
  }

  if (payload.slug !== undefined && payload.slug !== null && String(payload.slug).trim() !== '') {
    data.slug = await ensureUniqueSlug(payload.slug, invitation.id);
  }

  if (payload.description !== undefined) data.description = payload.description;
  if (payload.meta_description !== undefined) data.meta_description = payload.meta_description;
  if (payload.thumbnail_url !== undefined) data.thumbnail_url = payload.thumbnail_url;

  if (payload.html_content !== undefined) data.html_content = payload.html_content;
  if (payload.design_data !== undefined || payload.designData !== undefined) {
    data.design_data = serializeJsonField(
      payload.design_data !== undefined ? payload.design_data : payload.designData,
    );
  }
  if (payload.image_data !== undefined) {
    data.image_data = serializeJsonField(payload.image_data);
  }
  if (payload.custom_field_data !== undefined) {
    data.custom_field_data = serializeJsonField(payload.custom_field_data);
  }
  if (payload.map_data !== undefined) {
    data.map_data = serializeJsonField(payload.map_data);
  }
  if (payload.date_field_data !== undefined) {
    data.date_field_data = serializeJsonField(payload.date_field_data);
  }
  if (payload.music_data !== undefined) {
    data.music_data = serializeJsonField(payload.music_data);
  }
  if (payload.music_url !== undefined) data.music_url = payload.music_url;
  if (payload.music_autoplay !== undefined) {
    data.music_autoplay = toBoolean(payload.music_autoplay);
  }

  if (payload.groom_name !== undefined) data.groom_name = payload.groom_name;
  if (payload.bride_name !== undefined) data.bride_name = payload.bride_name;
  if (payload.event_date !== undefined) data.event_date = normalizeDateOnly(payload.event_date);
  if (payload.event_time !== undefined) data.event_time = payload.event_time;
  if (payload.event_location !== undefined) data.event_location = payload.event_location;
  if (payload.event_address !== undefined) data.event_address = payload.event_address;
  if (payload.open_effect !== undefined) data.open_effect = payload.open_effect;
  if (payload.fall_effect !== undefined) data.fall_effect = payload.fall_effect;
  if (payload.fall_custom_icons !== undefined) {
    data.fall_custom_icons = serializeJsonField(payload.fall_custom_icons);
  }
  if (payload.envelope_template !== undefined) {
    data.envelope_template = toPositiveInt(payload.envelope_template);
  }
  if (payload.event_visibility !== undefined) {
    data.event_visibility = serializeJsonField(payload.event_visibility);
  }

  if (payload.visibility !== undefined) {
    data.visibility = normalizeVisibility(payload.visibility, invitation.visibility);
  }
  if (payload.wishes_password !== undefined) {
    data.wishes_password = normalizeString(payload.wishes_password, 255);
  }
  if (payload.rsvp_password !== undefined) {
    data.rsvp_password = normalizeString(payload.rsvp_password, 255);
  }
  if (payload.wishes_visibility !== undefined) {
    data.wishes_visibility = normalizeVisibility(payload.wishes_visibility);
  }
  if (payload.rsvp_visibility !== undefined) {
    data.rsvp_visibility = normalizeVisibility(payload.rsvp_visibility);
  }
  if (payload.gift_visibility !== undefined) {
    data.gift_visibility = normalizeVisibility(payload.gift_visibility);
  }

  if (
    payload.template_id !== undefined
    && payload.template_id !== null
    && String(payload.template_id).trim() !== ''
  ) {
    const template = await findTemplateByIdentifier(payload.template_id);
    if (!template) throw notFound('template.not.found');
    data.template_id = template.id;
    if (payload.template_type === undefined) data.template_type = template.template_type;
    if (payload.is_premium === undefined) data.is_premium = Boolean(template.is_premium);
  }
  if (payload.template_type !== undefined) {
    data.template_type = normalizeString(payload.template_type, 30) || invitation.template_type;
  }
  if (payload.is_premium !== undefined) {
    data.is_premium = toBoolean(payload.is_premium);
  }

  if (payload.status !== undefined) {
    const nextStatus = normalizeStatus(payload.status, invitation.status) || invitation.status;
    data.status = nextStatus;
    if (nextStatus === 'published' && !invitation.published_at) {
      data.published_at = new Date();
    }
  }

  if (Object.keys(data).length > 0) {
    data.updated_by_uuid = actor.uuid;
    await invitation.update(data);
    await createVersion(invitation, actor, payload.version_note || 'update');
  }

  return serializeInvitation(
    await findInvitationByIdentifier(invitation.uuid),
    {
      includeContent: true,
      includeSecrets: true,
      lockFlags: { wishes_locked: false, rsvps_locked: false },
    },
  );
};

export const publishInvitation = async (identifier, payload = {}, actor) =>
  updateInvitation(identifier, { ...payload, status: 'published' }, actor);

export const deleteInvitations = async (payload = {}, actor) => {
  if (!actor) throw forbidden('forbidden');

  const identifiers = [];
  if (Array.isArray(payload.uuids)) identifiers.push(...payload.uuids);
  if (Array.isArray(payload.ids)) identifiers.push(...payload.ids);
  if (payload.uuid) identifiers.push(payload.uuid);
  if (payload.id) identifiers.push(payload.id);
  if (payload.slug) identifiers.push(payload.slug);

  const uniqueIdentifiers = [...new Set(identifiers.map((value) => String(value)).filter(Boolean))];
  if (uniqueIdentifiers.length === 0) {
    throw validationError('invitation.identifier.required');
  }

  let deleted = 0;
  for (const identifier of uniqueIdentifiers) {
    const invitation = await findInvitationByIdentifier(identifier);
    ensureWriteAccess(invitation, actor);
    await invitation.update({
      locked_by_user_uuid: null,
      locked_by_name: null,
      lock_editor_id: null,
      locked_at: null,
      lock_expires_at: null,
      updated_by_uuid: actor.uuid,
    });
    await invitation.destroy();
    deleted += 1;
  }

  return { deleted };
};

export const getInvitationVersions = async (identifier, options = {}) => {
  const invitation = await findInvitationByIdentifier(identifier);
  if (!options.actor) throw forbidden('forbidden');
  ensureWriteAccess(invitation, options.actor);

  const versions = await InvitationVersion.findAll({
    where: { invitation_id: invitation.id },
    order: [['version_number', 'DESC']],
  });

  const includeContent = toBoolean(options.includeContent, false);
  return versions.map((version) => serializeVersion(version, { includeContent }));
};

export const restoreInvitationVersion = async (identifier, versionNumber, actor) => {
  const invitation = await findInvitationByIdentifier(identifier);
  ensureWriteAccess(invitation, actor);

  const requestedVersion = toPositiveInt(versionNumber);
  if (!requestedVersion) throw validationError('version.number.required');

  const version = await InvitationVersion.findOne({
    where: {
      invitation_id: invitation.id,
      version_number: requestedVersion,
    },
  });
  if (!version) throw notFound('version.not.found');

  const snapshot = safeJsonParse(version.snapshot, {}) || {};
  const data = {};

  for (const field of SNAPSHOT_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(snapshot, field)) continue;
    if (field === 'template_id') continue;
    if (field === 'slug') continue;
    if (field === 'title') continue;
    if (field === 'status') continue;
    data[field] = snapshot[field];
  }

  data.title = normalizeString(snapshot.title, 255) || invitation.title;
  data.slug = await ensureUniqueSlug(snapshot.slug || invitation.slug, invitation.id);
  const nextStatus = normalizeStatus(snapshot.status, invitation.status) || invitation.status;
  data.status = nextStatus;
  if (nextStatus === 'published' && !invitation.published_at) {
    data.published_at = new Date();
  }

  if (snapshot.template_id) {
    const template = await findTemplateByIdentifier(snapshot.template_id);
    if (template) {
      data.template_id = template.id;
      data.template_type = snapshot.template_type || template.template_type;
    }
  }

  data.updated_by_uuid = actor.uuid;
  await invitation.update(data);
  await createVersion(invitation, actor, `restore:${requestedVersion}`);

  return serializeInvitation(
    await findInvitationByIdentifier(invitation.uuid),
    {
      includeContent: true,
      includeSecrets: true,
      lockFlags: { wishes_locked: false, rsvps_locked: false },
    },
  );
};

export const duplicateInvitation = async (identifier, actor) => {
  const invitation = await findInvitationByIdentifier(identifier);
  ensureWriteAccess(invitation, actor);

  const plain = invitation.get({ plain: true });
  const title = plain.title ? `${plain.title} (Bản sao)` : 'Thiệp mời (Bản sao)';
  const baseSlug = `${plain.slug || slugify(plain.title || 'thiep-moi')}-${Date.now()}`;

  return createInvitation(
    {
      template_id: plain.template_id,
      template_type: plain.template_type,
      title,
      slug: baseSlug,
      description: plain.description,
      meta_description: plain.meta_description,
      thumbnail_url: plain.thumbnail_url,
      html_content: plain.html_content,
      design_data: plain.design_data,
      image_data: plain.image_data,
      custom_field_data: plain.custom_field_data,
      map_data: plain.map_data,
      date_field_data: plain.date_field_data,
      music_data: plain.music_data,
      music_url: plain.music_url,
      music_autoplay: plain.music_autoplay,
      groom_name: plain.groom_name,
      bride_name: plain.bride_name,
      event_date: plain.event_date,
      event_time: plain.event_time,
      event_location: plain.event_location,
      event_address: plain.event_address,
      open_effect: plain.open_effect,
      fall_effect: plain.fall_effect,
      fall_custom_icons: plain.fall_custom_icons,
      envelope_template: plain.envelope_template,
      event_visibility: plain.event_visibility,
      visibility: 'private',
      wishes_password: plain.wishes_password,
      rsvp_password: plain.rsvp_password,
      wishes_visibility: plain.wishes_visibility,
      rsvp_visibility: plain.rsvp_visibility,
      gift_visibility: plain.gift_visibility,
      status: 'draft',
      is_premium: plain.is_premium,
    },
    actor,
  );
};

export const getPublicInvitation = async (identifier, query = {}, actor = null) => {
  const invitation = await findInvitationByIdentifier(identifier);

  if (!canAccessInvitation(invitation, actor)) {
    throw notFound('invitation.not.found');
  }

  const ownerView = Boolean(actor && canAccessInvitation(invitation, actor, { write: true }));
  if (invitation.status === 'published' && !ownerView) {
    await invitation.increment('views_count', { by: 1 }).catch(() => {});
    invitation.views_count = Number(invitation.views_count || 0) + 1;
  }

  const lockFlags = resolvePasswordFlags(invitation, query);
  const serialized = serializeInvitation(invitation, {
    includeContent: true,
    includeSecrets: false,
    lockFlags,
  });
  const collections = await getInvitationCollections(invitation, lockFlags);

  return {
    invitation: serialized,
    wishes: collections.wishes,
    rsvps: collections.rsvps,
    stats: {
      ...collections.stats,
      views: serialized.views_count,
    },
    wishes_locked: lockFlags.wishes_locked,
    rsvps_locked: lockFlags.rsvps_locked,
    rsvp_locked: lockFlags.rsvps_locked,
    wishes_visibility: serialized.wishes_visibility,
    rsvp_visibility: serialized.rsvp_visibility,
  };
};

// Lightweight payload for server-side Open Graph generation (Cloudflare
// Worker `thanhcong01`): only the fields needed for og:title /
// og:description / og:image, without html_content or wish/rsvp
// collections. Access rules mirror getPublicInvitation: anonymous
// callers can only resolve published invitations. No schema change —
// reuses thumbnail_url (falling back to the template thumbnail, same
// rule as serializeInvitation).
export const getInvitationOg = async (identifier, actor = null) => {
  const invitation = await findInvitationByIdentifier(identifier);

  if (!canAccessInvitation(invitation, actor)) {
    throw notFound('invitation.not.found');
  }

  const plain = invitation.get ? invitation.get({ plain: true }) : invitation;
  const template = plain?.template || null;

  return {
    title: plain.title,
    slug: plain.slug,
    description: plain.description ?? null,
    meta_description: plain.meta_description ?? null,
    thumbnail_url: plain.thumbnail_url || template?.thumbnail_url || null,
    template_thumbnail: template?.thumbnail_url || null,
    groom_name: plain.groom_name ?? null,
    bride_name: plain.bride_name ?? null,
    event_date: plain.event_date ?? null,
    event_time: plain.event_time ?? null,
    event_location: plain.event_location ?? null,
    event_address: plain.event_address ?? null,
    status: plain.status,
  };
};

const buildLockResponse = (invitation, actor) => {
  const active = isLockActive(invitation);
  const owner = active ? lockOwnerPayload(invitation) : null;
  const self = Boolean(
    active && actor?.uuid && invitation.locked_by_user_uuid === actor.uuid,
  );

  return {
    uuid: invitation.uuid,
    locked: active,
    self,
    owner,
    editor_id: active ? invitation.lock_editor_id : null,
    locked_at: active ? invitation.locked_at : null,
    expires_at: active ? invitation.lock_expires_at : null,
  };
};

export const checkInvitationLock = async (identifier, actor = null) => {
  const invitation = await findInvitationByIdentifier(identifier);
  await clearExpiredLock(invitation);
  return buildLockResponse(invitation, actor);
};

export const acquireInvitationLock = async (identifier, editorId, actor) => {
  const invitation = await findInvitationByIdentifier(identifier);
  ensureWriteAccess(invitation, actor);
  await clearExpiredLock(invitation);

  if (isLockActive(invitation) && invitation.locked_by_user_uuid !== actor.uuid) {
    throw buildLockedError(invitation);
  }

  const now = new Date();
  const wasActive = isLockActive(invitation);
  await invitation.update({
    locked_by_user_uuid: actor.uuid,
    locked_by_name: ownerDisplayName(actor),
    lock_editor_id: normalizeString(editorId, 100) || invitation.lock_editor_id || null,
    locked_at: wasActive ? invitation.locked_at || now : now,
    lock_expires_at: new Date(now.getTime() + env.invitation.lockTtlMs),
  });

  return buildLockResponse(invitation, actor);
};

export const refreshInvitationLock = async (identifier, editorId, actor) =>
  acquireInvitationLock(identifier, editorId, actor);

export const unlockInvitation = async (identifier, actor) => {
  const invitation = await findInvitationByIdentifier(identifier);
  if (!actor) throw forbidden('forbidden');

  if (!isLockActive(invitation)) {
    return { released: false, uuid: invitation.uuid };
  }

  if (invitation.locked_by_user_uuid !== actor.uuid && !isAdminActor(actor)) {
    return { released: false, uuid: invitation.uuid };
  }

  await invitation.update({
    locked_by_user_uuid: null,
    locked_by_name: null,
    lock_editor_id: null,
    locked_at: null,
    lock_expires_at: null,
  });

  return { released: true, uuid: invitation.uuid };
};

export default {
  listInvitations,
  getInvitation,
  createInvitation,
  updateInvitation,
  publishInvitation,
  deleteInvitations,
  getInvitationVersions,
  restoreInvitationVersion,
  duplicateInvitation,
  getPublicInvitation,
  getInvitationOg,
  checkInvitationLock,
  acquireInvitationLock,
  refreshInvitationLock,
  unlockInvitation,
};
