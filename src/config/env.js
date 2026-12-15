import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(SERVER_ROOT, '.env') });

const toBool = (value, fallback = false) => {
  if (value === undefined || value === null || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
};

const toInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const isProduction = process.env.NODE_ENV === 'production';
const uploadsDir = process.env.UPLOADS_DIR || './uploads';
const uploadsAbsoluteDir = path.isAbsolute(uploadsDir)
  ? uploadsDir
  : path.resolve(SERVER_ROOT, uploadsDir);

// ── Cloudflare R2 (S3-compatible) ───────────────────────────────────────────
// Không đặt bất kỳ R2_* nào -> local storage như cũ (dev/test).
// Đặt một phần -> lỗi khởi động rõ ràng, không chạy với cấu hình storage dở dang.
const r2AccountId = (process.env.R2_ACCOUNT_ID || '').trim();
const r2EndpointInput = (process.env.R2_ENDPOINT || '').trim().replace(/\/+$/, '');
const r2AccessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
const r2SecretAccessKey = process.env.R2_SECRET_ACCESS_KEY || '';
const r2BucketEnv = (process.env.R2_BUCKET_NAME || '').trim();
const r2Bucket = r2BucketEnv || 'nha-thiep-online';
const r2PublicUrl = (process.env.R2_PUBLIC_URL || '').trim().replace(/\/+$/, '');
const r2Region = (process.env.R2_REGION || 'auto').trim() || 'auto';
const r2Endpoint =
  r2EndpointInput ||
  (r2AccountId ? `https://${r2AccountId}.r2.cloudflarestorage.com` : '');
// Chỉ các biến định danh kết nối mới kích hoạt R2; R2_BUCKET_NAME/R2_REGION
// có giá trị mặc định vô hại nên không tính (để template trong .env trống
// vẫn chạy local bình thường cho tới khi điền key).
const r2Requested = Boolean(
  r2AccountId ||
    r2EndpointInput ||
    r2AccessKeyId ||
    r2SecretAccessKey.trim() ||
    r2PublicUrl,
);

if (r2Requested) {
  const missing = [];
  if (!r2Endpoint) missing.push('R2_ENDPOINT hoặc R2_ACCOUNT_ID');
  if (!r2AccessKeyId) missing.push('R2_ACCESS_KEY_ID');
  if (!r2SecretAccessKey.trim()) missing.push('R2_SECRET_ACCESS_KEY');
  if (!r2PublicUrl) missing.push('R2_PUBLIC_URL');
  if (missing.length > 0) {
    throw new Error(
      `Thiếu cấu hình Cloudflare R2: ${missing.join(', ')}. ` +
        'Bổ sung đầy đủ các biến R2_* hoặc xóa toàn bộ để dùng local storage.',
    );
  }
}

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction,
  port: toInt(process.env.PORT, 4000),
  appName: process.env.APP_NAME || 'Nhà Thiệp Online API',
  appUrl: process.env.APP_URL || `http://localhost:${toInt(process.env.PORT, 4000)}`,
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  bodyLimit: process.env.BODY_LIMIT || '10mb',
  corsOrigins: (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean),

  db: {
    dialect: process.env.DB_DIALECT || 'sqlite',
    storage: process.env.DB_STORAGE || './data/nhathieponline.sqlite',
    host: process.env.DB_HOST || '127.0.0.1',
    port: toInt(process.env.DB_PORT, 3306),
    name: process.env.DB_NAME || 'nhathieponline_wedding',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    logging: toBool(process.env.DB_LOGGING, false),
    autoSync: toBool(process.env.DB_AUTO_SYNC, !isProduction),
    seedOnStart: toBool(process.env.DB_SEED_ON_START, !isProduction),
    // Mặc định KHÔNG tự tạo/khôi phục mẫu thiệp seed khi khởi động server.
    seedWeddingTemplates: toBool(process.env.DB_SEED_WEDDING_TEMPLATES, false),
  },

  jwt: {
    secret: process.env.JWT_SECRET || 'change-me-access-secret',
    expiresIn: process.env.JWT_EXPIRES_IN || '1h',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'change-me-refresh-secret',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
  },

  cookie: {
    secure: toBool(process.env.COOKIE_SECURE, isProduction),
    sameSite: process.env.COOKIE_SAME_SITE || 'lax',
    domain: process.env.COOKIE_DOMAIN || undefined,
  },

  security: {
    bcryptRounds: toInt(process.env.BCRYPT_ROUNDS, 10),
    authRateLimitWindowMs: toInt(process.env.AUTH_RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
    authRateLimitMax: toInt(process.env.AUTH_RATE_LIMIT_MAX, 50),
  },

  uploads: {
    dir: uploadsDir,
    absoluteDir: uploadsAbsoluteDir,
    maxBytes: toInt(process.env.UPLOAD_MAX_BYTES, 25 * 1024 * 1024),
    urlPrefix: '/uploads',
  },

  // driver: 'r2' khi cấu hình R2 đầy đủ, ngược lại giữ local storage.
  // File cũ trên VPS vẫn được phục vụ qua /uploads như trước.
  storage: {
    driver: r2Requested ? 'r2' : 'local',
    r2: {
      enabled: r2Requested,
      accountId: r2AccountId,
      endpoint: r2Endpoint,
      bucket: r2Bucket,
      publicUrl: r2PublicUrl,
      region: r2Region,
      accessKeyId: r2AccessKeyId,
      secretAccessKey: r2SecretAccessKey,
    },
  },

  invitation: {
    lockTtlMs: toInt(process.env.INVITATION_LOCK_TTL_MS, 5 * 60 * 1000),
  },

  payment: {
    orderExpiresMinutes: toInt(process.env.ORDER_EXPIRES_MINUTES, 24 * 60),
    autoConfirm: toBool(process.env.PAYMENT_AUTO_CONFIRM, false),
    bankCode: process.env.BANK_CODE || 'VCB',
    bankName: process.env.BANK_NAME || 'Vietcombank',
    accountNumber: process.env.BANK_ACCOUNT_NUMBER || '0123456789',
    accountName: process.env.BANK_ACCOUNT_NAME || 'NHÀ THIỆP ONLINE',
    transferPrefix: process.env.BANK_TRANSFER_PREFIX || 'NHATHIEPONLINE',
    sepay: {
      webhookSecret: process.env.SEPAY_WEBHOOK_SECRET || '',
      bankCode: (
        process.env.SEPAY_BANK_CODE ||
        process.env.BANK_CODE ||
        'ICB'
      ).trim() || 'ICB',
      bankName: (
        process.env.SEPAY_BANK_NAME ||
        process.env.BANK_NAME ||
        'VietinBank'
      ).trim() || 'VietinBank',
      bankAccount: (
        process.env.SEPAY_BANK_ACCOUNT ||
        process.env.BANK_ACCOUNT_NUMBER ||
        ''
      ).trim(),
      accountName:
        process.env.SEPAY_ACCOUNT_NAME || process.env.BANK_ACCOUNT_NAME || '',
      paymentPrefix:
        (process.env.SEPAY_PAYMENT_PREFIX || 'DH').trim().toUpperCase() || 'DH',
      timestampToleranceSeconds: toInt(
        process.env.SEPAY_TIMESTAMP_TOLERANCE_SECONDS,
        300,
      ),
    },
  },

  seed: {
    adminEmail: process.env.ADMIN_EMAIL || 'admin@nhathiep.com',
    adminUserName: process.env.ADMIN_USER_NAME || 'admin',
    adminPassword: process.env.ADMIN_PASSWORD || 'Admin@123456',
    adminFirstName: process.env.ADMIN_FIRST_NAME || 'Super',
    adminLastName: process.env.ADMIN_LAST_NAME || 'Admin',
    firstUserIsAdmin: toBool(process.env.FIRST_USER_IS_ADMIN, true),
  },

  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
  },

  passwordReset: {
    exposeToken: toBool(process.env.PASSWORD_RESET_EXPOSE_TOKEN, !isProduction),
    expiresMinutes: toInt(process.env.PASSWORD_RESET_EXPIRES_MINUTES, 30),
  },
};

export default env;
