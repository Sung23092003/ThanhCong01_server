const VIETNAMESE_MAP = {
  đ: 'd',
  Đ: 'D',
};

export const slugify = (value, fallback = '') => {
  const normalized = String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, (char) => VIETNAMESE_MAP[char] || 'd')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

  return normalized || fallback;
};

export const buildUniqueSuffix = (base, attempt) =>
  attempt <= 0 ? base : `${base}-${attempt}`;

export default { slugify, buildUniqueSuffix };
