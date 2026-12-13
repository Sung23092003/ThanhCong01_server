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
