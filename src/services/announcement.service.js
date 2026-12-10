import { Op } from 'sequelize';
import Announcement from '../models/announcement.model.js';
import { notFound } from '../utils/errors.js';

const MODE_ONCE = 'once';
const MODE_ALWAYS = 'always';

const normalizeMode = (value) => (value === MODE_ALWAYS ? MODE_ALWAYS : MODE_ONCE);

const normalizeString = (value, max) =>
  value === undefined || value === null ? null : String(value).slice(0, max);

const parseDate = (value) => {
  if (value === undefined || value === null || value === '') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const isExpired = (expiresAt) => {
  if (!expiresAt) return false;
  return new Date(expiresAt).getTime() <= Date.now();
};

export const serialize = (row) => {
  if (!row) return null;
  const plain = typeof row.get === 'function' ? row.get({ plain: true }) : row;
  const expiresAt = plain.expires_at ?? plain.expiresAt ?? null;
  return {
    id: plain.id,
    title: plain.title,
    description: plain.description ?? '',
    image: plain.image ?? '',
    displayMode: normalizeMode(plain.display_mode ?? plain.displayMode),
    expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
    isActive: plain.is_active === true || plain.isActive === true,
    expired: isExpired(expiresAt),
    createdAt: plain.created_at ?? plain.createdAt ?? null,
    updatedAt: plain.updated_at ?? plain.updatedAt ?? null,
  };
};

export const listAnnouncements = async () => {
  const rows = await Announcement.findAll({ order: [['id', 'DESC']] });
  return rows.map(serialize);
};

export const getActiveAnnouncement = async () => {
  const rows = await Announcement.findAll({
    where: { is_active: true },
    order: [['id', 'DESC']],
  });
  const found = rows.find((row) => !isExpired(row.expires_at));
  return serialize(found);
};

const buildPayload = (payload = {}) => {
  const data = {};
  if (payload.title !== undefined) data.title = (normalizeString(payload.title, 255) || '').trim();
  if (payload.description !== undefined) data.description = normalizeString(payload.description, 5000);
  if (payload.image !== undefined) data.image = normalizeString(payload.image, 500);
  if (payload.displayMode !== undefined || payload.display_mode !== undefined) {
    data.display_mode = normalizeMode(payload.displayMode ?? payload.display_mode);
  }
  if (payload.expiresAt !== undefined || payload.expires_at !== undefined) {
    data.expires_at = parseDate(payload.expiresAt ?? payload.expires_at);
  }
  if (payload.isActive !== undefined || payload.is_active !== undefined) {
    const raw = payload.isActive ?? payload.is_active;
    data.is_active = raw === true || raw === 'true' || raw === 1 || raw === '1';
  }
  return data;
};

export const createAnnouncement = async (payload = {}, actorId = null) => {
  const data = buildPayload(payload);
  if (!data.title) {
    data.title = 'Thông báo';
  }
  const row = await Announcement.create({ ...data, created_by: actorId });

  if (row.is_active) {
    await Announcement.update(
      { is_active: false },
      { where: { is_active: true, id: { [Op.ne]: row.id } } },
    );
  }

  return serialize(row);
};

export const updateAnnouncement = async (id, payload = {}) => {
  const row = await Announcement.findByPk(id);
  if (!row) throw notFound('announcement.not.found');

  const data = buildPayload(payload);
  await row.update(data);

  if (row.is_active) {
    await Announcement.update(
      { is_active: false },
      { where: { is_active: true, id: { [Op.ne]: row.id } } },
    );
  }

  return serialize(row);
};

export const deleteAnnouncement = async (id) => {
  const row = await Announcement.findByPk(id);
  if (!row) throw notFound('announcement.not.found');
  await row.destroy();
  return { id: Number(id) };
};
