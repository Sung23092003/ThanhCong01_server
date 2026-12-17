import { Op } from 'sequelize';
import Category from '../models/category.model.js';
import Template from '../models/template.model.js';
import TemplateFavorite from '../models/templateFavorite.model.js';
import Order from '../models/order.model.js';
import { notFound, validationError } from '../utils/errors.js';
import { buildRangePagination, resolveRange } from '../utils/pagination.js';
import { slugify } from '../utils/slug.js';
import { ensureCategoryExists } from './category.service.js';

const CATEGORY_INCLUDE = {
  model: Category,
  as: 'category',
  required: false,
  attributes: ['id', 'uuid', 'name', 'slug'],
};

const toBoolean = (value, fallback = false) => {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  return ['1', 'true', 'yes', 'on', 'active', 'published', 'enabled'].includes(
    String(value).trim().toLowerCase(),
  );
};

const parseBooleanQuery = (value) => {
  if (value === undefined || value === '') return undefined;
  return toBoolean(value, false);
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

const normalizeTags = (value) => {
  if (Array.isArray(value)) return value.map((item) => String(item)).filter(Boolean);
  if (typeof value === 'string' && value.trim()) {
    const parsed = safeJsonParse(value, null);
    if (Array.isArray(parsed)) return parsed.map((item) => String(item)).filter(Boolean);
    return value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
};

const serializeTags = (value) => JSON.stringify(normalizeTags(value));

const serializeJsonField = (value) => {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
};

const normalizeStatus = (value) => {
  const status = String(value ?? '').trim().toLowerCase();
  if (['active', 'published', 'enabled', '1', 'true'].includes(status)) return 'active';
  if (['inactive', 'disabled', '0', 'false'].includes(status)) return 'inactive';
  if (status === 'draft') return 'draft';
  return null;
};

const parseIdList = (value) => {
  if (value === undefined || value === null || value === '') return null;
  const values = Array.isArray(value) ? value : String(value).split(',');
  const ids = values
    .map((item) => Number.parseInt(item, 10))
    .filter((item) => Number.isFinite(item) && item > 0);
  return ids.length ? ids : null;
};

const getUserRoleSlugs = (user) =>
  (Array.isArray(user?.roles) ? user.roles : [])
    .map((role) => (typeof role === 'string' ? role : role?.slug))
    .filter(Boolean)
    .map((slug) => String(slug).toLowerCase());

const isAdminLikeUser = (user) =>
  getUserRoleSlugs(user).some((slug) =>
    ['admin', 'super-admin', 'super_admin'].includes(slug),
  );

const paidOrderClausesForUser = (user) => {
  const userClauses = [];
  if (user?.id) userClauses.push({ user_id: user.id });
  if (user?.uuid) userClauses.push({ user_uuid: user.uuid });
  if (!userClauses.length) return null;
  return [
    { status: { [Op.notIn]: ['refunded', 'cancelled', 'failed'] } },
    { [Op.or]: [{ status: 'paid' }, { payment_status: 'paid' }] },
    { [Op.or]: userClauses },
  ];
};

const getPurchasedTemplateIdSet = async (user, templateIds = []) => {
  const clauses = paidOrderClausesForUser(user);
  const ids = [...new Set((templateIds || []).filter(Boolean))];
  if (!clauses || !ids.length) return new Set();

  const rows = await Order.findAll({
    where: { template_id: { [Op.in]: ids }, [Op.and]: clauses },
    attributes: ['template_id'],
  });
  return new Set(rows.map((row) => row.get('template_id')));
};

const serializeTemplate = (template, options = {}) => {
  const {
    includeContent = true,
    isFavorite = false,
    isPurchased = false,
    userUuid = null,
    isAdmin = false,
  } = options;
  const plain = typeof template?.get === 'function' ? template.get({ plain: true }) : template;
  if (!plain) return null;

  const category = plain.category || null;
  const status = plain.status || (plain.is_active ? 'active' : 'inactive');
  const designData = includeContent ? safeJsonParse(plain.design_data, null) : undefined;
  const price = Number(plain.price || 0);
  const premium = Boolean(plain.is_premium);
  const isOwner = Boolean(
    userUuid && plain.created_by_uuid && String(plain.created_by_uuid) === String(userUuid),
  );
  const hasAccess =
    !premium || price <= 0 || Boolean(isPurchased) || isOwner || Boolean(isAdmin);

  return {
    id: plain.id,
    template_id: plain.id,
    uuid: plain.uuid,
    category_id: plain.category_id ?? null,
    category_name: category?.name || '',
    category_slug: category?.slug || '',
    category: category?.name || '',
    category_detail: category
      ? { id: category.id, uuid: category.uuid, name: category.name, slug: category.slug }
      : null,
    name: plain.name,
    slug: plain.slug,
    description: plain.description || '',
    thumbnail: plain.thumbnail_url || '',
    thumbnail_url: plain.thumbnail_url || '',
    preview_url: plain.preview_url || '',
    template_type: plain.template_type || 'html',
    price,
    is_premium: premium,
    isPremium: premium,
    is_purchased: Boolean(isPurchased),
    is_owner: isOwner,
    has_access: hasAccess,
    is_editable: Boolean(plain.is_editable),
    is_featured: Boolean(plain.is_featured),
    isFeatured: Boolean(plain.is_featured),
    is_active: Boolean(plain.is_active),
    isActive: Boolean(plain.is_active),
    status,
    tags: normalizeTags(plain.tags),
    usage_count: Number(plain.usage_count || 0),
    is_favorite: Boolean(isFavorite),
    created_by_uuid: plain.created_by_uuid || null,
    updated_by_uuid: plain.updated_by_uuid || null,
    created_at: plain.created_at ?? plain.createdAt ?? null,
    updated_at: plain.updated_at ?? plain.updatedAt ?? null,
    deleted_at: plain.deleted_at ?? null,
    ...(includeContent
      ? {
          html_template: plain.html_template || null,
          design_data: designData,
          designData,
        }
      : {}),
  };
};

const buildIdentifierWhere = (query = {}) => {
  const where = {};
  const uuid = String(query.uuid || '').trim();
  const slug = String(query.slug || '').trim();
  const rawId = query.template_id ?? query.id;

  if (uuid) where.uuid = uuid;
  if (slug) where.slug = slug;
  if (rawId !== undefined && rawId !== null && rawId !== '') {
    const id = Number.parseInt(rawId, 10);
    if (Number.isFinite(id)) where.id = id;
  }

  return where;
};

const findTemplateRecord = async (identifier, options = {}) => {
  const value = String(identifier ?? '').trim();
  if (!value) return null;

  const where = /^\d+$/.test(value)
    ? { id: Number(value) }
    : /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
      ? { uuid: value }
      : { slug: value };

  return Template.findOne({
    where,
    include: [CATEGORY_INCLUDE],
    ...options,
  });
};

const ensureUniqueSlug = async (value, excludeId = null) => {
  const base = slugify(value, `template-${Date.now()}`);
  let candidate = base;
  let attempt = 0;

  while (attempt < 50) {
    const where = { slug: candidate };
    if (excludeId) where.id = { [Op.ne]: excludeId };
    const exists = await Template.count({ where, paranoid: false });
    if (!exists) return candidate;
    attempt += 1;
    candidate = `${base}-${attempt}`;
  }

  return `${base}-${Date.now()}`;
};

const getFavoriteIds = async (userId) => {
  if (!userId) return [];
  const rows = await TemplateFavorite.findAll({
    where: { user_id: userId },
    attributes: ['template_id'],
  });
  return rows.map((row) => row.template_id);
};

const emptyListResult = (range) => ({
  templates: [],
  pagination: buildRangePagination({
    page: range.page,
    limit: range.limit,
    total: 0,
    from: range.from,
    to: range.to,
  }),
});

export const listTemplates = async (query = {}, options = {}) => {
  const range = resolveRange(query, { defaultLimit: 10, maxLimit: 200 });
  const includeDeleted = toBoolean(query.include_deleted, false);
  const identifierWhere = buildIdentifierWhere(query);
  const hasIdentifier = Object.keys(identifierWhere).length > 0;
  const includeContent = toBoolean(query.include_content, false) || hasIdentifier;
  const user = options.user || null;

  const where = { ...identifierWhere };

  const keyword = String(query.keyword || query.search || query.q || '').trim();
  if (keyword) {
    const like = `%${keyword}%`;
    where[Op.or] = [
      { name: { [Op.like]: like } },
      { slug: { [Op.like]: like } },
      { description: { [Op.like]: like } },
      { tags: { [Op.like]: like } },
    ];
  }

  const categoryIds = parseIdList(
    query.category_id ?? query.categoryId ?? query['category_id[]'] ?? query['category_id'],
  );
  if (categoryIds) where.category_id = { [Op.in]: categoryIds };

  const isActive = parseBooleanQuery(query.is_active);
  if (isActive !== undefined) where.is_active = isActive;

  const isPremium = parseBooleanQuery(query.is_premium);
  if (isPremium !== undefined) where.is_premium = isPremium;

  const isFeatured = parseBooleanQuery(query.is_featured);
  if (isFeatured !== undefined) where.is_featured = isFeatured;

  const isEditable = parseBooleanQuery(query.is_editable);
  if (isEditable !== undefined) where.is_editable = isEditable;

  const normalizedStatus = query.status !== undefined ? normalizeStatus(query.status) : null;
  if (normalizedStatus === 'draft') {
    where.status = 'draft';
  } else if (normalizedStatus) {
    where.is_active = normalizedStatus === 'active';
  }

  const createdBy = String(query.created_by_uuid || query.user_uuid || '').trim();
  if (createdBy) where.created_by_uuid = createdBy;

  const isFavorite = parseBooleanQuery(query.is_favorite);
  if (isFavorite === true) {
    if (!user?.id) return emptyListResult(range);
    const favoriteIds = await getFavoriteIds(user.id);
    if (!favoriteIds.length) return emptyListResult(range);
    if (where.id) {
      where.id = { [Op.in]: favoriteIds.filter((id) => id === where.id) };
    } else {
      where.id = { [Op.in]: favoriteIds };
    }
  }

  const sortable = new Set([
    'id',
    'name',
    'slug',
    'price',
    'is_premium',
    'is_featured',
    'is_active',
    'status',
    'usage_count',
    'created_at',
    'updated_at',
  ]);
  const requestedSort = String(query.sort_by || query.sortBy || '').trim();
  const sortBy = sortable.has(requestedSort) ? requestedSort : null;
  const sortDir = String(
    query.sort_dir || query.sort_order || query.sortOrder || query.order || 'DESC',
  ).toUpperCase() === 'ASC'
    ? 'ASC'
    : 'DESC';

  const requestedSortLower = requestedSort.toLowerCase();
  let order;
  if (sortBy) {
    order = [[sortBy, sortDir], ['id', 'DESC']];
  } else if (requestedSortLower === 'popular') {
    order = [['usage_count', 'DESC'], ['id', 'DESC']];
  } else if (requestedSortLower === 'newest') {
    order = [['created_at', 'DESC'], ['id', 'DESC']];
  } else {
    order = [['is_featured', 'DESC'], ['usage_count', 'DESC'], ['created_at', 'DESC'], ['id', 'DESC']];
  }

  const findOptions = {
    where,
    include: [CATEGORY_INCLUDE],
    paranoid: !includeDeleted,
    distinct: true,
    offset: range.offset,
    limit: range.limit,
    order,
  };

  if (!includeContent) {
    findOptions.attributes = { exclude: ['html_template', 'design_data'] };
  }

  const { rows, count } = await Template.findAndCountAll(findOptions);

  const favoriteIds = user?.id ? new Set(await getFavoriteIds(user.id)) : new Set();
  const purchasedIds = await getPurchasedTemplateIdSet(
    user,
    rows.map((row) => row.id),
  );
  const userIsAdmin = isAdminLikeUser(user);

  return {
    templates: rows.map((row) =>
      serializeTemplate(row, {
        includeContent,
        isFavorite: favoriteIds.has(row.id),
        isPurchased: purchasedIds.has(row.id),
        userUuid: user?.uuid || null,
        isAdmin: userIsAdmin,
      }),
    ),
    pagination: buildRangePagination({
      page: range.page,
      limit: range.limit,
      total: count,
      from: range.from,
      to: range.to,
    }),
  };
};

export const getTemplate = async (identifier, options = {}) => {
  const template = await findTemplateRecord(identifier, options);
  if (!template) throw notFound('template.not.found');

  const user = options.user || null;
  const purchasedIds = await getPurchasedTemplateIdSet(user, [template.id]);

  return serializeTemplate(template, {
    includeContent: true,
    isPurchased: purchasedIds.has(template.id),
    userUuid: user?.uuid || null,
    isAdmin: isAdminLikeUser(user),
  });
};

export const createTemplate = async (payload = {}, actor = null) => {
  const name = String(payload.name || '').trim();
  if (!name) {
    throw validationError('name.required', [{ field: 'name', message: 'name.required' }]);
  }

  await ensureCategoryExists(payload.category_id);

  const slug = await ensureUniqueSlug(payload.slug || name);
  const normalizedStatus = normalizeStatus(payload.status);
  const isActive = payload.is_active !== undefined
    ? toBoolean(payload.is_active, true)
    : normalizedStatus
      ? normalizedStatus === 'active'
      : true;
  const status = normalizedStatus || (isActive ? 'active' : 'inactive');
  const price = Number(payload.price);

  const template = await Template.create({
    category_id: payload.category_id ?? null,
    name,
    slug,
    description: payload.description ?? null,
    thumbnail_url: payload.thumbnail_url ?? payload.thumbnail ?? null,
    preview_url: payload.preview_url ?? payload.thumbnail_url ?? payload.thumbnail ?? null,
    template_type:
      payload.template_type ||
      (payload.html_template ? 'html' : payload.design_data ? 'canvas' : 'html'),
    html_template: payload.html_template ?? null,
    design_data: serializeJsonField(payload.design_data ?? payload.designData),
    price: Number.isFinite(price) ? price : 0,
    is_premium: toBoolean(payload.is_premium, false),
    is_editable: toBoolean(payload.is_editable, true),
    is_featured: toBoolean(payload.is_featured, false),
    is_active: isActive,
    status,
    tags: serializeTags(payload.tags),
    usage_count: Number.parseInt(payload.usage_count, 10) || 0,
    created_by_uuid: payload.created_by_uuid || payload.user_uuid || payload.uuid || actor?.uuid || null,
    updated_by_uuid: actor?.uuid || null,
  });

  return getTemplate(template.uuid);
};

export const updateTemplate = async (identifier, payload = {}, actor = null) => {
  const template = await findTemplateRecord(identifier, { paranoid: false });
  if (!template || template.deleted_at) throw notFound('template.not.found');

  const updateData = {};

  if (payload.name !== undefined) {
    const name = String(payload.name || '').trim();
    if (!name) {
      throw validationError('name.required', [{ field: 'name', message: 'name.required' }]);
    }
    updateData.name = name;
  }

  if (payload.slug !== undefined) {
    updateData.slug = await ensureUniqueSlug(
      payload.slug || updateData.name || template.name,
      template.id,
    );
  }

  if (payload.category_id !== undefined) {
    await ensureCategoryExists(payload.category_id);
    updateData.category_id = payload.category_id ?? null;
  }

  if (payload.description !== undefined) updateData.description = payload.description ?? null;
  if (payload.thumbnail_url !== undefined || payload.thumbnail !== undefined) {
    updateData.thumbnail_url = payload.thumbnail_url ?? payload.thumbnail ?? null;
  }
  if (payload.preview_url !== undefined) updateData.preview_url = payload.preview_url ?? null;
  if (payload.template_type !== undefined) updateData.template_type = payload.template_type;
  if (payload.html_template !== undefined) updateData.html_template = payload.html_template ?? null;

  if (payload.design_data !== undefined || payload.designData !== undefined) {
    updateData.design_data = serializeJsonField(payload.design_data ?? payload.designData);
  }

  if (payload.price !== undefined) {
    const price = Number(payload.price);
    if (!Number.isFinite(price)) {
      throw validationError('price.invalid', [{ field: 'price', message: 'price.invalid' }]);
    }
    updateData.price = price;
  }

  if (payload.is_premium !== undefined) updateData.is_premium = toBoolean(payload.is_premium, false);
  if (payload.is_editable !== undefined) updateData.is_editable = toBoolean(payload.is_editable, true);
  if (payload.is_featured !== undefined) updateData.is_featured = toBoolean(payload.is_featured, false);

  if (payload.status !== undefined) {
    const status = normalizeStatus(payload.status);
    if (status) {
      updateData.status = status;
      updateData.is_active = status === 'active';
    }
  } else if (payload.is_active !== undefined) {
    const isActive = toBoolean(payload.is_active, true);
    updateData.is_active = isActive;
    updateData.status = isActive ? 'active' : 'inactive';
  }

  if (payload.tags !== undefined) updateData.tags = serializeTags(payload.tags);
  if (payload.usage_count !== undefined) {
    updateData.usage_count = Number.parseInt(payload.usage_count, 10) || 0;
  }

  updateData.updated_by_uuid = actor?.uuid || template.updated_by_uuid || null;

  await template.update(updateData);
  return getTemplate(template.uuid);
};

export const updateTemplateStatus = async (identifier, status) => {
  const template = await findTemplateRecord(identifier);
  if (!template) throw notFound('template.not.found');

  const normalizedStatus = normalizeStatus(status);
  if (!normalizedStatus) {
    throw validationError('status.invalid', [{ field: 'status', message: 'status.invalid' }]);
  }

  await template.update({
    status: normalizedStatus,
    is_active: normalizedStatus === 'active',
  });

  return serializeTemplate(template, { includeContent: false });
};

export const deleteTemplate = async (identifier) => {
  const template = await findTemplateRecord(identifier);
  if (!template) throw notFound('template.not.found');

  const id = template.id;
  const uuid = template.uuid;
  await template.destroy();
  return { id, uuid };
};

export const deleteTemplates = async (payload = {}) => {
  const ids = parseIdList(payload.ids ?? payload.id) || [];
  const uuids = (Array.isArray(payload.uuids) ? payload.uuids : payload.uuids ? [payload.uuids] : [])
    .map((item) => String(item).trim())
    .filter(Boolean);

  if (!ids.length && !uuids.length) {
    throw validationError('ids.required', [{ field: 'ids', message: 'ids.required' }]);
  }

  const conditions = [];
  if (ids.length) conditions.push({ id: { [Op.in]: ids } });
  if (uuids.length) conditions.push({ uuid: { [Op.in]: uuids } });

  const where = { [Op.or]: conditions };
  const count = await Template.destroy({ where });
  return { deleted: count, ids, uuids };
};

export const toggleFavorite = async (identifier, user) => {
  if (!user?.id) throw validationError('user.required', [{ field: 'user', message: 'user.required' }]);

  const template = await findTemplateRecord(identifier);
  if (!template) throw notFound('template.not.found');

  const existing = await TemplateFavorite.findOne({
    where: { user_id: user.id, template_id: template.id },
  });

  if (existing) {
    await existing.destroy();
    return { template_id: template.id, uuid: template.uuid, is_favorite: false };
  }

  await TemplateFavorite.create({ user_id: user.id, template_id: template.id });
  return { template_id: template.id, uuid: template.uuid, is_favorite: true };
};

export const getTemplateFavorites = async (user) => {
  if (!user?.id) return [];
  const ids = await getFavoriteIds(user.id);
  if (!ids.length) return [];
  return Template.findAll({
    where: { id: { [Op.in]: ids } },
    include: [CATEGORY_INCLUDE],
  });
};

export default {
  listTemplates,
  getTemplate,
  createTemplate,
  updateTemplate,
  updateTemplateStatus,
  deleteTemplate,
  deleteTemplates,
  toggleFavorite,
  getTemplateFavorites,
};
