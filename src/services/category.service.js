import { Op } from 'sequelize';
import Category from '../models/category.model.js';
import { notFound, validationError } from '../utils/errors.js';
import { buildRangePagination, resolveRange } from '../utils/pagination.js';
import { slugify } from '../utils/slug.js';

const toBoolean = (value, fallback = false) => {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  return ['1', 'true', 'yes', 'on', 'active', 'published', 'enabled'].includes(
    String(value).trim().toLowerCase(),
  );
};

const parseBooleanQuery = (value) => {
  if (value === undefined) return undefined;
  return toBoolean(value, false);
};

const serializeCategory = (category) => {
  const plain = typeof category?.get === 'function' ? category.get({ plain: true }) : category;
  if (!plain) return null;

  return {
    id: plain.id,
    uuid: plain.uuid,
    name: plain.name,
    slug: plain.slug,
    description: plain.description || '',
    icon: plain.icon || '',
    display_order: Number(plain.display_order || 0),
    is_active: Boolean(plain.is_active),
    created_at: plain.created_at ?? plain.createdAt ?? null,
    updated_at: plain.updated_at ?? plain.updatedAt ?? null,
    deleted_at: plain.deleted_at ?? null,
  };
};

const findByIdentifier = async (identifier, options = {}) => {
  const value = String(identifier ?? '').trim();
  if (!value) return null;

  const where = /^\d+$/.test(value)
    ? { id: Number(value) }
    : /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
      ? { uuid: value }
      : { slug: value };

  return Category.findOne({ where, ...options });
};

const ensureUniqueSlug = async (value, excludeId = null) => {
  const base = slugify(value, `category-${Date.now()}`);
  let candidate = base;
  let attempt = 0;

  while (attempt < 50) {
    const where = { slug: candidate };
    if (excludeId) where.id = { [Op.ne]: excludeId };
    const exists = await Category.count({ where, paranoid: false });
    if (!exists) return candidate;
    attempt += 1;
    candidate = `${base}-${attempt}`;
  }

  return `${base}-${Date.now()}`;
};

export const listCategories = async (query = {}) => {
  const range = resolveRange(query, { defaultLimit: 10, maxLimit: 200 });
  const includeDeleted = toBoolean(query.include_deleted, false);
  const keyword = String(query.keyword || query.search || query.q || '').trim();

  const where = {};

  if (keyword) {
    const like = `%${keyword}%`;
    where[Op.or] = [
      { name: { [Op.like]: like } },
      { slug: { [Op.like]: like } },
      { description: { [Op.like]: like } },
    ];
  }

  const isActive = parseBooleanQuery(query.is_active);
  if (isActive !== undefined) where.is_active = isActive;

  if (query.status !== undefined) {
    const status = String(query.status).trim().toLowerCase();
    if (['active', 'published', 'enabled', '1', 'true'].includes(status)) where.is_active = true;
    if (['inactive', 'draft', 'disabled', '0', 'false'].includes(status)) where.is_active = false;
  }

  const sortable = new Set(['id', 'name', 'slug', 'display_order', 'is_active', 'created_at', 'updated_at']);
  const requestedSort = String(query.sort_by || query.sortBy || '').trim();
  const sortBy = sortable.has(requestedSort) ? requestedSort : 'display_order';
  const sortDir = String(query.sort_dir || query.sort_order || query.order || 'ASC').toUpperCase() === 'DESC'
    ? 'DESC'
    : 'ASC';

  const { rows, count } = await Category.findAndCountAll({
    where,
    paranoid: !includeDeleted,
    offset: range.offset,
    limit: range.limit,
    order: sortBy === 'display_order'
      ? [['display_order', sortDir], ['name', 'ASC']]
      : [[sortBy, sortDir], ['display_order', 'ASC']],
  });

  return {
    categories: rows.map(serializeCategory),
    pagination: buildRangePagination({
      page: range.page,
      limit: range.limit,
      total: count,
      from: range.from,
      to: range.to,
    }),
  };
};

export const getCategory = async (identifier) => {
  const category = await findByIdentifier(identifier);
  if (!category) throw notFound('category.not.found');
  return serializeCategory(category);
};

export const createCategory = async (payload = {}) => {
  const name = String(payload.name || '').trim();
  if (!name) throw validationError('name.required', [{ field: 'name', message: 'name.required' }]);

  const slug = await ensureUniqueSlug(payload.slug || name);
  const maxOrder = Number(await Category.max('display_order')) || 0;
  const displayOrder = Number.parseInt(payload.display_order, 10);

  const category = await Category.create({
    name,
    slug,
    description: payload.description ?? null,
    icon: payload.icon ?? null,
    display_order: Number.isFinite(displayOrder) ? displayOrder : maxOrder + 1,
    is_active: toBoolean(payload.is_active, true),
  });

  return serializeCategory(category);
};

export const updateCategory = async (identifier, payload = {}) => {
  const category = await findByIdentifier(identifier, { paranoid: false });
  if (!category || category.deleted_at) throw notFound('category.not.found');

  const updateData = {};

  if (payload.name !== undefined) {
    const name = String(payload.name || '').trim();
    if (!name) throw validationError('name.required', [{ field: 'name', message: 'name.required' }]);
    updateData.name = name;
  }

  if (payload.slug !== undefined) {
    updateData.slug = await ensureUniqueSlug(payload.slug || updateData.name || category.name, category.id);
  } else if (updateData.name && updateData.name !== category.name) {
    updateData.slug = await ensureUniqueSlug(updateData.name, category.id);
  }

  if (payload.description !== undefined) updateData.description = payload.description ?? null;
  if (payload.icon !== undefined) updateData.icon = payload.icon ?? null;

  if (payload.display_order !== undefined) {
    const displayOrder = Number.parseInt(payload.display_order, 10);
    if (!Number.isFinite(displayOrder)) {
      throw validationError('display_order.invalid', [
        { field: 'display_order', message: 'display_order.invalid' },
      ]);
    }
    updateData.display_order = displayOrder;
  }

  if (payload.is_active !== undefined) updateData.is_active = toBoolean(payload.is_active, true);

  await category.update(updateData);
  return serializeCategory(category);
};

export const deleteCategory = async (identifier) => {
  const category = await findByIdentifier(identifier);
  if (!category) throw notFound('category.not.found');

  const uuid = category.uuid;
  const id = category.id;
  await category.destroy();
  return { id, uuid };
};

export const findCategoryBySlug = async (slug) => Category.findOne({ where: { slug: String(slug) } });

export const ensureCategoryExists = async (categoryId) => {
  if (categoryId === undefined || categoryId === null || categoryId === '') return null;
  const numericId = Number.parseInt(categoryId, 10);
  if (!Number.isFinite(numericId)) {
    throw validationError('category.invalid', [{ field: 'category_id', message: 'category.invalid' }]);
  }

  const category = await Category.findByPk(numericId);
  if (!category) {
    throw validationError('category.not.found', [
      { field: 'category_id', message: 'category.not.found' },
    ]);
  }
  return category;
};

export const categorySlugExists = async (slug, excludeId = null) => {
  const where = { slug: String(slug) };
  if (excludeId) where.id = { [Op.ne]: excludeId };
  return Boolean(await Category.count({ where, paranoid: false }));
};

export default {
  listCategories,
  getCategory,
  createCategory,
  updateCategory,
  deleteCategory,
  findCategoryBySlug,
  ensureCategoryExists,
  categorySlugExists,
};
