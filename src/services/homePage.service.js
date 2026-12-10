import { Op } from 'sequelize';
import env from '../config/env.js';
import HomePage, { normalizeDomain } from '../models/homePage.model.js';
import Template from '../models/template.model.js';
import Category from '../models/category.model.js';
import User from '../models/user.model.js';
import { conflict, notFound, validationError } from '../utils/errors.js';
import { buildRangePagination, resolveRange } from '../utils/pagination.js';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const normalizeString = (value, max = 1000) => {
  if (value === undefined || value === null) return null;
  const result = String(value).trim();
  if (!result) return null;
  return result.slice(0, max);
};

const normalizeHtmlContent = (value) => {
  if (value === undefined || value === null) return null;
  return String(value);
};

const parseJson = (value, fallback = null) => {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (char) => {
    const map = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return map[char] || char;
  });

const buildTemplateFallbackHtml = (template) => {
  const plain = template?.get ? template.get({ plain: true }) : template;
  const name = escapeHtml(plain?.name || 'Mẫu trang chủ');
  const description = escapeHtml(plain?.description || '');
  const thumbnail = plain?.thumbnail_url
    ? `<img src="${escapeHtml(plain.thumbnail_url)}" alt="${name}" />`
    : '';

  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${name}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Arial, Helvetica, sans-serif; background: #fdf8f4; color: #2f241f; }
    main { max-width: 960px; margin: 0 auto; padding: 48px 20px; text-align: center; }
    h1 { font-size: 36px; margin: 0 0 16px; }
    p { font-size: 18px; line-height: 1.6; color: #6b5a50; }
    img { max-width: 100%; border-radius: 16px; margin-top: 24px; }
  </style>
</head>
<body>
  <main>
    <h1>${name}</h1>
    ${description ? `<p>${description}</p>` : ''}
    ${thumbnail}
  </main>
</body>
</html>`;
};

const getBaseUrl = (req) => {
  const forwarded = req?.get?.('x-forwarded-proto');
  const protocol = forwarded
    ? String(forwarded).split(',')[0].trim()
    : req?.protocol || 'http';
  const host = req?.get?.('host');
  return (host ? `${protocol}://${host}` : env.appUrl).replace(/\/+$/, '');
};

const serializeHomePage = (homePage, req, options = {}) => {
  const plain = homePage?.get ? homePage.get({ plain: true }) : homePage;
  if (!plain) return null;

  const baseUrl = getBaseUrl(req);
  const user = plain.user || null;

  return {
    id: plain.id,
    uuid: plain.uuid,
    user_id: plain.user_id ?? null,
    user_uuid: plain.user_uuid ?? null,
    domain: plain.domain ?? null,
    title: plain.title ?? null,
    html_url: plain.uuid
      ? `${baseUrl}/api/v1/wedding/home_page_html/${plain.uuid}`
      : null,
    thumbnail_url: plain.thumbnail_url ?? null,
    status: plain.status ?? 'active',
    is_system: Boolean(plain.is_system),
    metadata: parseJson(plain.metadata, null),
    full_name: user?.full_name ?? null,
    email: user?.email ?? null,
    user_name: user?.user_name ?? null,
    phone_number: user?.phone_number ?? null,
    user: user
      ? {
        id: user.id,
        uuid: user.uuid,
        full_name: user.full_name ?? null,
        email: user.email ?? null,
        user_name: user.user_name ?? null,
        phone_number: user.phone_number ?? null,
      }
      : null,
    created_at: plain.created_at ?? plain.createdAt ?? null,
    updated_at: plain.updated_at ?? plain.updatedAt ?? null,
    ...(options.includeContent
      ? { html_content: plain.html_content ?? '' }
      : {}),
  };
};

const serializeHomeTemplate = (template, req) => {
  const plain = template?.get ? template.get({ plain: true }) : template;
  if (!plain) return null;

  const baseUrl = getBaseUrl(req);
  const category = plain.category?.name || plain.category?.slug || null;

  return {
    id: plain.id,
    uuid: plain.uuid,
    name: plain.name ?? null,
    slug: plain.slug ?? null,
    description: plain.description ?? null,
    category,
    category_id: plain.category_id ?? null,
    thumbnail_url: plain.thumbnail_url ?? null,
    preview_url: plain.preview_url ?? null,
    template_type: plain.template_type ?? null,
    is_premium: Boolean(plain.is_premium),
    price: Number(plain.price) || 0,
    html_url: plain.uuid
      ? `${baseUrl}/api/v1/wedding/home_template_html/${plain.uuid}`
      : null,
    created_at: plain.created_at ?? plain.createdAt ?? null,
    updated_at: plain.updated_at ?? plain.updatedAt ?? null,
  };
};

const findUserByIdentifier = async (identifier) => {
  const value = normalizeString(identifier, 255);
  if (!value) throw validationError('user.identifier.required');

  const where = UUID_RE.test(value)
    ? { uuid: value }
    : /^\d+$/.test(value)
      ? { id: Number.parseInt(value, 10) }
      : { [Op.or]: [{ user_name: value }, { email: value.toLowerCase() }] };

  const user = await User.findOne({ where });
  if (!user) throw notFound('user.not.found');
  return user;
};

const findHomePage = async (identifier) => {
  const value = normalizeString(identifier, 255);
  if (!value) return null;

  const where = UUID_RE.test(value)
    ? { uuid: value }
    : /^\d+$/.test(value)
      ? { id: Number.parseInt(value, 10) }
      : { domain: normalizeDomain(value) };

  return HomePage.findOne({ where });
};

const findTemplate = async (identifier) => {
  const value = normalizeString(identifier, 255);
  if (!value) return null;

  const where = UUID_RE.test(value)
    ? { uuid: value }
    : /^\d+$/.test(value)
      ? { id: Number.parseInt(value, 10) }
      : { slug: value.toLowerCase() };

  return Template.findOne({ where });
};

export const getHomePage = async (query = {}, req = null) => {
  const identifier =
    query.id ??
    query.home_page_id ??
    query.homePageId ??
    query.uuid ??
    query.home_page_uuid ??
    query.homePageUuid;

  let homePage = null;
  if (identifier !== undefined && identifier !== null && identifier !== '') {
    homePage = await findHomePage(identifier);
  } else {
    const domain = normalizeDomain(query.domain ?? query.host ?? query.site);
    if (domain) homePage = await HomePage.findOne({ where: { domain } });
  }

  return serializeHomePage(homePage, req, { includeContent: true });
};

export const listAgencyHomePages = async (query = {}, req = null) => {
  const range = resolveRange(query, { defaultLimit: 10, maxLimit: 200 });
  const clauses = [{ is_system: false }];

  const domain = normalizeDomain(query.domain);
  if (domain) clauses.push({ domain });

  const userUuid = normalizeString(query.user_uuid ?? query.userUuid, 255);
  if (userUuid) clauses.push({ user_uuid: userUuid });

  const status = normalizeString(query.status, 30);
  if (status) clauses.push({ status: status.toLowerCase() });

  const keyword = normalizeString(
    query.keyword ?? query.q ?? query.search,
    255,
  );
  if (keyword) {
    clauses.push({
      [Op.or]: [
        { domain: { [Op.like]: `%${keyword}%` } },
        { title: { [Op.like]: `%${keyword}%` } },
      ],
    });
  }

  const { rows, count } = await HomePage.findAndCountAll({
    where: { [Op.and]: clauses },
    include: [
      {
        model: User,
        as: 'user',
        attributes: ['id', 'uuid', 'full_name', 'email', 'user_name', 'phone_number'],
        required: false,
      },
    ],
    order: [
      ['updated_at', 'DESC'],
      ['id', 'DESC'],
    ],
    limit: range.limit,
    offset: range.offset,
    distinct: true,
  });

  return {
    pages: rows.map((row) => serializeHomePage(row, req)),
    pagination: buildRangePagination({
      page: range.page,
      limit: range.limit,
      total: Number(count) || 0,
      from: range.from,
      to: range.to,
    }),
  };
};

export const getHomePageTemplates = async (query = {}, req = null) => {
  const range = resolveRange(query, { defaultLimit: 10, maxLimit: 200 });
  const clauses = [{ is_active: true }];

  const keyword = normalizeString(
    query.keyword ?? query.q ?? query.search,
    255,
  );
  if (keyword) {
    clauses.push({
      [Op.or]: [
        { name: { [Op.like]: `%${keyword}%` } },
        { slug: { [Op.like]: `%${keyword}%` } },
      ],
    });
  }

  const categoryId = query.category_id ?? query.categoryId;
  if (categoryId !== undefined && categoryId !== null && /^\d+$/.test(String(categoryId))) {
    clauses.push({ category_id: Number.parseInt(categoryId, 10) });
  }

  const { rows, count } = await Template.findAndCountAll({
    where: { [Op.and]: clauses },
    include: [
      {
        model: Category,
        as: 'category',
        attributes: ['id', 'name', 'slug'],
        required: false,
      },
    ],
    order: [
      ['is_featured', 'DESC'],
      ['created_at', 'DESC'],
      ['id', 'DESC'],
    ],
    limit: range.limit,
    offset: range.offset,
    distinct: true,
  });

  return {
    templates: rows.map((row) => serializeHomeTemplate(row, req)),
    pagination: buildRangePagination({
      page: range.page,
      limit: range.limit,
      total: Number(count) || 0,
      from: range.from,
      to: range.to,
    }),
  };
};

export const createAgencyHomePage = async (payload = {}, req = null) => {
  const userIdentifier =
    payload.uuid ??
    payload.user_uuid ??
    payload.userUuid ??
    payload.user_id ??
    payload.userId;
  if (!userIdentifier) throw validationError('user.identifier.required');

  const user = await findUserByIdentifier(userIdentifier);
  const domain = normalizeDomain(payload.domain ?? payload.host ?? payload.site);
  if (!domain) throw validationError('home_page.domain.required');

  const rawHtmlContent =
    payload.html_content ?? payload.htmlContent ?? payload.html ?? payload.content;
  const htmlContent = normalizeHtmlContent(rawHtmlContent);
  if (!htmlContent || !htmlContent.trim()) {
    throw validationError('home_page.html_content.required');
  }

  const title =
    normalizeString(payload.title, 255) ||
    user.full_name ||
    user.user_name ||
    domain;
  const thumbnailUrl = normalizeString(
    payload.thumbnail_url ?? payload.thumbnailUrl,
    1000,
  );
  const metadata = payload.metadata ?? null;

  const existing = await HomePage.findOne({ where: { domain } });
  if (existing) {
    if (existing.is_system || existing.user_id !== user.id) {
      throw conflict('home_page.domain.exists');
    }

    await existing.update({
      user_uuid: user.uuid,
      title,
      html_content: htmlContent,
      thumbnail_url: thumbnailUrl ?? existing.thumbnail_url,
      metadata: metadata ?? existing.metadata,
    });
    return serializeHomePage(existing, req, { includeContent: true });
  }

  const homePage = await HomePage.create({
    user_id: user.id,
    user_uuid: user.uuid,
    domain,
    title,
    html_content: htmlContent,
    thumbnail_url: thumbnailUrl,
    status: 'active',
    is_system: false,
    metadata,
  });

  return serializeHomePage(homePage, req, { includeContent: true });
};

export const updateHomePage = async (payload = {}, req = null) => {
  const homePageIdentifier =
    payload.home_page_id ??
    payload.homePageId ??
    payload.home_page_uuid ??
    payload.homePageUuid ??
    payload.id;
  const userIdentifier =
    payload.uuid ??
    payload.user_uuid ??
    payload.userUuid ??
    payload.user_id ??
    payload.userId;

  let user = null;
  if (userIdentifier !== undefined && userIdentifier !== null && userIdentifier !== '') {
    user = await findUserByIdentifier(userIdentifier);
  }

  const domain = normalizeDomain(payload.domain ?? payload.host ?? payload.site);
  const rawHtmlContent =
    payload.html_content ?? payload.htmlContent ?? payload.html ?? payload.content;
  const hasHtmlContent = rawHtmlContent !== undefined && rawHtmlContent !== null;
  const htmlContent = hasHtmlContent ? normalizeHtmlContent(rawHtmlContent) : null;
  const title = normalizeString(payload.title, 255);
  const thumbnailUrl = normalizeString(
    payload.thumbnail_url ?? payload.thumbnailUrl,
    1000,
  );
  const status = normalizeString(payload.status, 30)?.toLowerCase() || null;
  const metadata = payload.metadata;

  let homePage = null;
  if (
    homePageIdentifier !== undefined &&
    homePageIdentifier !== null &&
    homePageIdentifier !== ''
  ) {
    homePage = await findHomePage(homePageIdentifier);
    if (!homePage) throw notFound('home_page.not.found');
  } else if (domain) {
    homePage = await HomePage.findOne({ where: { domain } });
  }

  if (homePage) {
    if (domain && domain !== homePage.domain) {
      const duplicate = await HomePage.findOne({ where: { domain } });
      if (duplicate && duplicate.id !== homePage.id) {
        throw conflict('home_page.domain.exists');
      }
    }

    const data = {};
    if (domain) data.domain = domain;
    if (hasHtmlContent) data.html_content = htmlContent ?? '';
    if (title) data.title = title;
    if (thumbnailUrl !== null) data.thumbnail_url = thumbnailUrl;
    if (status) data.status = status;
    if (metadata !== undefined) data.metadata = metadata;
    if (user) {
      data.user_id = user.id;
      data.user_uuid = user.uuid;
      data.is_system = false;
    }

    await homePage.update(data);
    return serializeHomePage(homePage, req, { includeContent: true });
  }

  if (!domain) throw validationError('home_page.domain.required');

  const homePageData = {
    domain,
    title: title || user?.full_name || user?.user_name || domain,
    html_content: hasHtmlContent ? htmlContent ?? '' : '',
    thumbnail_url: thumbnailUrl,
    status: status || 'active',
    metadata: metadata ?? null,
  };

  if (user) {
    homePageData.user_id = user.id;
    homePageData.user_uuid = user.uuid;
    homePageData.is_system = false;
  } else {
    homePageData.user_id = null;
    homePageData.user_uuid = null;
    homePageData.is_system = true;
  }

  const created = await HomePage.create(homePageData);
  return serializeHomePage(created, req, { includeContent: true });
};

export const getHomePageHtml = async (identifier) => {
  const homePage = await findHomePage(identifier);
  if (!homePage) throw notFound('home_page.not.found');
  return homePage.html_content || '';
};

export const getHomeTemplateHtml = async (identifier) => {
  const template = await findTemplate(identifier);
  if (!template) throw notFound('template.not.found');
  const html = template.html_template;
  if (html && String(html).trim()) return html;
  return buildTemplateFallbackHtml(template);
};
