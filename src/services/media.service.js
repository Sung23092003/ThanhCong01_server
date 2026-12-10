import crypto from 'node:crypto';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Op } from 'sequelize';
import env from '../config/env.js';
import MediaFile from '../models/mediaFile.model.js';
import {
  conflict,
  notFound,
  validationError,
} from '../utils/errors.js';
import { buildRangePagination, resolveRange } from '../utils/pagination.js';

const UPLOADS_ROOT = env.uploads.absoluteDir;
const DEFAULT_FOLDER = 'wedding';
const UPLOAD_EXPIRES_MS = 30 * 60 * 1000;

const getRoleSlugs = (actor) =>
  (Array.isArray(actor?.roles) ? actor.roles : [])
    .map((role) => (typeof role === 'string' ? role : role?.slug))
    .filter(Boolean)
    .map((slug) => String(slug).toLowerCase());

const isAdminActor = (actor) => {
  const roles = getRoleSlugs(actor);
  return roles.includes('admin') || roles.includes('super-admin') || roles.includes('super_admin');
};

// Hạn mức bộ nhớ theo role: admin/wedding_collaborator 10GB,
// online_card_management/tester 2GB, còn lại 100MB.
const resolveActorMaxStorage = (actor) => {
  const roles = getRoleSlugs(actor);
  const GB = 1024 * 1024 * 1024;
  const MB = 1024 * 1024;
  if (roles.includes('admin') || roles.includes('wedding_collaborator')) return 10 * GB;
  if (roles.includes('online_card_management') || roles.includes('tester')) return 2 * GB;
  return 100 * MB;
};

// Tổng dung lượng đã dùng của actor (tính từ MediaFile).
const getActorUsedBytes = async (actor) => {
  try {
    const where = {};
    if (!isAdminActor(actor) && actor?.uuid) where.uploaded_by_uuid = actor.uuid;
    const rows = await MediaFile.findAll({ where, attributes: ['file_size'] });
    return rows.reduce((sum, row) => sum + (Number(row.file_size) || 0), 0);
  } catch (_) {
    return 0;
  }
};

const normalizeRelativePath = (value, fallback = '') => {
  const raw = String(value ?? '').replace(/\\/g, '/').trim().replace(/^\/+|\/+$/g, '');
  if (!raw) return fallback;

  const parts = [];
  for (const part of raw.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') throw validationError('invalid.path');
    const cleaned = part
      .replace(/[\u0000-\u001f<>:"|?*]/g, '-')
      .trim()
      .replace(/[. ]+$/g, '');
    if (cleaned) parts.push(cleaned);
  }

  return parts.join('/') || fallback;
};

const sanitizeExt = (value) => {
  const ext = String(value ?? '')
    .trim()
    .replace(/^\./, '')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase()
    .slice(0, 10);
  return ext || 'bin';
};

const ensureSafeAbsolutePath = (relativePath) => {
  const normalized = normalizeRelativePath(relativePath, '');
  if (!normalized) throw validationError('invalid.path');

  const absolute = path.resolve(UPLOADS_ROOT, normalized);
  if (absolute !== UPLOADS_ROOT && !absolute.startsWith(`${UPLOADS_ROOT}${path.sep}`)) {
    throw validationError('invalid.path');
  }
  return absolute;
};

const ensureDefaultFolders = async () => {
  await fsp.mkdir(path.join(UPLOADS_ROOT, DEFAULT_FOLDER), { recursive: true });
  await fsp.mkdir(path.join(UPLOADS_ROOT, 'music'), { recursive: true });
};

const getBaseUrl = (req) => {
  const host = req?.get?.('host');
  const protocol = req?.protocol || 'http';
  return (host ? `${protocol}://${host}` : env.appUrl).replace(/\/+$/, '');
};

const buildPublicUrl = (req, fileKey) => {
  const encoded = String(fileKey)
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `${getBaseUrl(req)}${env.uploads.urlPrefix}/${encoded}`;
};

const serializeMediaFile = (file, req) => {
  const plain = file?.get ? file.get({ plain: true }) : file;
  const fileKey = String(plain.file_key || '').replace(/\\/g, '/');
  const url = buildPublicUrl(req, fileKey);
  const size = plain.size === null || plain.size === undefined
    ? null
    : Number(plain.size);

  return {
    id: plain.id,
    file_key: fileKey,
    key: fileKey,
    name: plain.name || path.basename(fileKey),
    file_name: plain.name || path.basename(fileKey),
    original_name: plain.original_name || plain.name || path.basename(fileKey),
    folder: plain.folder,
    ext: plain.ext,
    mime_type: plain.mime_type,
    file_size: size,
    size,
    status: plain.status,
    url,
    final_url: url,
    url_path: `${env.uploads.urlPrefix}/${fileKey}`,
    uploaded_by_uuid: plain.uploaded_by_uuid,
    uploaded_at: plain.uploaded_at ?? null,
    created_at: plain.created_at ?? plain.createdAt ?? null,
    updated_at: plain.updated_at ?? plain.updatedAt ?? null,
  };
};

const getFileRow = async (fileKey, actor) => {
  const normalized = normalizeRelativePath(fileKey, '');
  if (!normalized) throw validationError('file.key.required');

  const where = { file_key: normalized };
  if (!isAdminActor(actor)) where.uploaded_by_uuid = actor?.uuid || null;
  const file = await MediaFile.findOne({ where });
  if (!file) throw notFound('file.not.found');
  return file;
};

export const presignUpload = async (payload = {}, actor, req) => {
  if (!actor) throw validationError('auth.required');
  await ensureDefaultFolders();

  const requestedSize = Number(payload.size);
  if (Number.isFinite(requestedSize) && requestedSize > env.uploads.maxBytes) {
    throw validationError('file.too.large');
  }

  // Giới hạn tổng dung lượng theo role (max_storage).
  const roleMaxStorage = resolveActorMaxStorage(actor);
  const usedBytes = await getActorUsedBytes(actor);
  if (
    Number.isFinite(requestedSize) &&
    usedBytes + requestedSize > roleMaxStorage
  ) {
    throw validationError('file.storage.limit.exceeded');
  }

  const folder = normalizeRelativePath(payload.folder, DEFAULT_FOLDER) || DEFAULT_FOLDER;
  const ext = sanitizeExt(payload.ext);
  const fileKey = `${folder}/${crypto.randomUUID()}.${ext}`;
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + UPLOAD_EXPIRES_MS);

  await MediaFile.create({
    file_key: fileKey,
    name: payload.name ? String(payload.name).slice(0, 500) : null,
    original_name: payload.name ? String(payload.name).slice(0, 500) : null,
    folder,
    ext,
    size: Number.isFinite(requestedSize) ? requestedSize : null,
    status: 'pending',
    upload_token: token,
    upload_expires_at: expiresAt,
    uploaded_by_uuid: actor.uuid,
  });

  const finalUrl = buildPublicUrl(req, fileKey);
  return {
    file_key: fileKey,
    upload_url: `${getBaseUrl(req)}/api/v1/system/upload/${token}`,
    final_url: finalUrl,
    url: finalUrl,
    expires_at: expiresAt,
  };
};

export const receiveUpload = async (token, buffer, headers, req) => {
  const file = await MediaFile.findOne({
    where: { upload_token: token, status: 'pending' },
  });
  if (!file) throw notFound('upload.not.found');
  if (
    file.upload_expires_at
    && new Date(file.upload_expires_at).getTime() < Date.now()
  ) {
    throw validationError('upload.expired');
  }
  if (!buffer || !buffer.length) throw validationError('file.empty');
  if (buffer.length > env.uploads.maxBytes) throw validationError('file.too.large');

  const absolute = ensureSafeAbsolutePath(file.file_key);
  await fsp.mkdir(path.dirname(absolute), { recursive: true });
  await fsp.writeFile(absolute, buffer);

  await file.update({
    status: 'uploaded',
    size: buffer.length,
    mime_type: headers?.['content-type'] || null,
    uploaded_at: new Date(),
    upload_token: null,
    upload_expires_at: null,
  });

  return serializeMediaFile(file, req);
};

export const confirmUpload = async (payload = {}, actor, req) => {
  const normalized = normalizeRelativePath(payload.file_key, '');
  if (!normalized) throw validationError('file.key.required');

  const where = { file_key: normalized };
  if (!isAdminActor(actor)) where.uploaded_by_uuid = actor?.uuid || null;
  const file = await MediaFile.findOne({ where });
  if (!file) throw notFound('file.not.found');
  if (file.status !== 'uploaded') throw validationError('file.not.uploaded');

  const name = payload.name ? String(payload.name).trim().slice(0, 500) : null;
  if (name) await file.update({ name, original_name: name });

  return serializeMediaFile(file, req);
};

export const listFiles = async (query = {}, actor, req) => {
  await ensureDefaultFolders();

  const range = resolveRange(query, { defaultLimit: 20, maxLimit: 200 });
  const where = { status: 'uploaded' };

  const folderRaw = query.folder ?? query.path ?? '';
  const folder = folderRaw === '' ? '' : normalizeRelativePath(folderRaw, '');
  if (folder) where.folder = folder;

  if (!isAdminActor(actor)) where.uploaded_by_uuid = actor?.uuid || null;

  const { rows, count } = await MediaFile.findAndCountAll({
    where,
    offset: range.offset,
    limit: range.limit,
    order: [['created_at', 'DESC'], ['id', 'DESC']],
  });

  return {
    files: rows.map((file) => serializeMediaFile(file, req)),
    pagination: buildRangePagination({
      page: range.page,
      limit: range.limit,
      total: count,
      from: range.from,
      to: range.to,
    }),
  };
};

export const listFolders = async (parent = '') => {
  await ensureDefaultFolders();

  const parentPath = normalizeRelativePath(parent, '');
  const absolute = parentPath ? ensureSafeAbsolutePath(parentPath) : UPLOADS_ROOT;

  let entries = [];
  try {
    entries = await fsp.readdir(absolute, { withFileTypes: true });
  } catch (error) {
    if (error?.code === 'ENOENT') return [];
    throw error;
  }

  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const relative = parentPath ? `${parentPath}/${entry.name}` : entry.name;
      return {
        name: relative,
        path: relative,
        folder: relative,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
};

export const createFolder = async (folder) => {
  const normalized = normalizeRelativePath(folder, '');
  if (!normalized) throw validationError('folder.required');

  const absolute = ensureSafeAbsolutePath(normalized);
  await fsp.mkdir(absolute, { recursive: true });
  return { name: normalized, path: normalized, folder: normalized };
};

export const renameFolder = async (oldFolder, newFolder) => {
  const source = normalizeRelativePath(oldFolder, '');
  const target = normalizeRelativePath(newFolder, '');
  if (!source) throw validationError('folder.required');
  if (!target) throw validationError('folder.required');
  if (source === target) {
    return { name: target, path: target, folder: target };
  }
  if (target.startsWith(`${source}/`)) {
    throw validationError('folder.invalid.target');
  }

  const sourceAbsolute = ensureSafeAbsolutePath(source);
  const targetAbsolute = ensureSafeAbsolutePath(target);

  try {
    await fsp.access(sourceAbsolute);
  } catch {
    throw notFound('folder.not.found');
  }

  try {
    await fsp.access(targetAbsolute);
    throw conflict('folder.already.exists');
  } catch (error) {
    if (error?.name === 'AppError') throw error;
    if (error?.code !== 'ENOENT') throw error;
  }

  await fsp.mkdir(path.dirname(targetAbsolute), { recursive: true });
  await fsp.rename(sourceAbsolute, targetAbsolute);

  const files = await MediaFile.findAll({
    where: {
      [Op.or]: [
        { folder: source },
        { folder: { [Op.like]: `${source}/%` } },
      ],
    },
  });

  for (const file of files) {
    const oldFolderPath = String(file.folder || '');
    const nextFolder = oldFolderPath === source
      ? target
      : `${target}${oldFolderPath.slice(source.length)}`;
    const oldKey = String(file.file_key || '');
    const nextKey = oldKey.startsWith(`${source}/`)
      ? `${target}${oldKey.slice(source.length)}`
      : oldKey;
    await file.update({ folder: nextFolder, file_key: nextKey });
  }

  return { name: target, path: target, folder: target };
};

export const deleteFolder = async (folder) => {
  const normalized = normalizeRelativePath(folder, '');
  if (!normalized) throw validationError('folder.required');

  const absolute = ensureSafeAbsolutePath(normalized);
  await fsp.rm(absolute, { recursive: true, force: true });

  await MediaFile.destroy({
    where: {
      [Op.or]: [
        { folder: normalized },
        { folder: { [Op.like]: `${normalized}/%` } },
      ],
    },
  });

  return { deleted: true, folder: normalized };
};

export const deleteFile = async (fileKey, actor) => {
  const file = await getFileRow(fileKey, actor);
  const absolute = ensureSafeAbsolutePath(file.file_key);

  try {
    await fsp.unlink(absolute);
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }

  await file.destroy();
  return { deleted: true, file_key: file.file_key };
};

export const getFile = async (fileKey, actor) => getFileRow(fileKey, actor);

export const mediaRoot = UPLOADS_ROOT;

export default {
  presignUpload,
  receiveUpload,
  confirmUpload,
  listFiles,
  listFolders,
  createFolder,
  renameFolder,
  deleteFolder,
  deleteFile,
  getFile,
  mediaRoot,
};
