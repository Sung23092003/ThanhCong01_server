import SystemSetting from '../models/systemSetting.model.js';

const MAINTENANCE_KEY = 'maintenance';

export const DEFAULT_MAINTENANCE = {
  enabled: false,
  title: 'Website đang được bảo trì',
  message:
    'Chúng tôi đang nâng cấp hệ thống để mang đến trải nghiệm tốt hơn. Vui lòng quay lại sau ít phút. Xin cảm ơn!',
  contactEmail: '',
  contactPhone: '',
  expectedAt: '',
  updatedAt: null,
};

const safeParse = (raw) => {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const normalizeString = (value, max) =>
  value === undefined || value === null ? undefined : String(value).slice(0, max);

export const getMaintenance = async () => {
  const row = await SystemSetting.findOne({ where: { key: MAINTENANCE_KEY } });
  const stored = safeParse(row?.value);
  return {
    ...DEFAULT_MAINTENANCE,
    ...stored,
    enabled: stored.enabled === true,
  };
};

export const updateMaintenance = async (payload = {}) => {
  const current = await getMaintenance();

  const next = {
    ...current,
    ...(payload.enabled !== undefined
      ? { enabled: payload.enabled === true || payload.enabled === 'true' }
      : {}),
    ...(payload.title !== undefined ? { title: normalizeString(payload.title, 255) } : {}),
    ...(payload.message !== undefined ? { message: normalizeString(payload.message, 2000) } : {}),
    ...(payload.contactEmail !== undefined
      ? { contactEmail: normalizeString(payload.contactEmail, 255) }
      : {}),
    ...(payload.contactPhone !== undefined
      ? { contactPhone: normalizeString(payload.contactPhone, 50) }
      : {}),
    ...(payload.expectedAt !== undefined
      ? { expectedAt: normalizeString(payload.expectedAt, 100) }
      : {}),
    updatedAt: new Date().toISOString(),
  };

  const [row] = await SystemSetting.findOrCreate({
    where: { key: MAINTENANCE_KEY },
    defaults: { value: JSON.stringify(next) },
  });
  await row.update({ value: JSON.stringify(next) });

  return next;
};
