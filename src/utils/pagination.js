export const getPage = (value, fallback = 1) => {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return fallback;
  return parsed === 0 ? 1 : parsed;
};

export const getLimit = (value, fallback = 10, max = 200) => {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, max);
};

export const buildPagination = ({ page, limit, total }) => {
  const totalPages = limit > 0 ? Math.ceil(total / limit) : 0;
  return {
    page,
    limit,
    total,
    total_items: total,
    total_pages: totalPages,
    totalPages,
    has_next: page < totalPages,
    has_prev: page > 1,
  };
};

export const toOffset = (page, limit) => (page - 1) * limit;

const toPositiveInt = (value) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

export const resolveRange = (query = {}, options = {}) => {
  const defaultLimit = options.defaultLimit ?? 10;
  const maxLimit = options.maxLimit ?? 200;

  const from = toPositiveInt(query.from);
  const to = toPositiveInt(query.to);

  if (from) {
    const rawLimit = to && to >= from ? to - from + 1 : defaultLimit;
    const limit = Math.min(Math.max(1, rawLimit), maxLimit);
    return {
      from,
      to: from + limit - 1,
      offset: from - 1,
      limit,
      page: Math.floor((from - 1) / limit) + 1,
    };
  }

  const page = getPage(query.page ?? query.current_page, 1);
  const limit = getLimit(query.limit ?? query.per_page ?? query.page_size, defaultLimit, maxLimit);
  return {
    from: toOffset(page, limit) + 1,
    to: toOffset(page, limit) + limit,
    offset: toOffset(page, limit),
    limit,
    page,
  };
};

export const buildRangePagination = ({ page, limit, total, from, to }) => {
  const totalPages = limit > 0 ? Math.ceil(total / limit) : 0;
  const resolvedFrom = total > 0 ? Math.min(from, total) : 0;
  const resolvedTo = total > 0 ? Math.min(Math.max(to, resolvedFrom), total) : 0;

  return {
    page,
    limit,
    per_page: limit,
    current_page: page,
    total,
    total_items: total,
    total_pages: totalPages,
    totalPages,
    from: resolvedFrom,
    to: resolvedTo,
    has_next: page < totalPages,
    has_prev: page > 1,
  };
};

export default {
  getPage,
  getLimit,
  buildPagination,
  toOffset,
  resolveRange,
  buildRangePagination,
};
