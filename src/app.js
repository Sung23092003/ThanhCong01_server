import fs from 'node:fs';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import env from './config/env.js';
import apiRoutes from './routes/index.js';
import { errorHandler, notFoundHandler } from './middlewares/error.js';

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }),
);

const normalizeOrigin = (value) => {
  try {
    const url = new URL(String(value).trim());
    return `${url.protocol}//${url.host}`.toLowerCase();
  } catch {
    return null;
  }
};

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const wildcardOriginMatcher = (pattern) => {
  const normalized = String(pattern).trim().toLowerCase();
  if (!normalized) return null;

  const source = normalized
    .split('*')
    .map(escapeRegExp)
    .join('.*');
  const regex = new RegExp(`^${source}$`, 'i');
  return (origin) => regex.test(String(origin).trim());
};

const subdomainOriginMatcher = (allowedOrigin) => {
  const normalized = normalizeOrigin(allowedOrigin);
  if (!normalized) return null;

  const allowed = new URL(normalized);
  const allowedHost = allowed.hostname.toLowerCase();

  return (origin) => {
    try {
      const candidate = new URL(String(origin).trim());
      if (candidate.protocol !== allowed.protocol) return false;
      if (candidate.port !== allowed.port) return false;

      const candidateHost = candidate.hostname.toLowerCase();
      return (
        candidateHost === allowedHost ||
        candidateHost.endsWith(`.${allowedHost}`)
      );
    } catch {
      return false;
    }
  };
};

const originMatchers = (() => {
  const configured = [...env.corsOrigins, env.frontendUrl].filter(Boolean);

  if (configured.some((origin) => String(origin).trim() === '*')) {
    return [() => true];
  }

  const matchers = [];

  for (const configuredOrigin of configured) {
    const value = String(configuredOrigin).trim();
    if (!value) continue;

    if (value.includes('*')) {
      const matcher = wildcardOriginMatcher(value);
      if (matcher) matchers.push(matcher);
      continue;
    }

    const normalized = normalizeOrigin(value);
    if (!normalized) continue;

    matchers.push(
      (origin) => String(origin).trim().toLowerCase() === normalized,
    );

    const subdomainMatcher = subdomainOriginMatcher(normalized);
    if (subdomainMatcher) matchers.push(subdomainMatcher);
  }

  return matchers;
})();

const isOriginAllowed = (origin) => {
  if (!origin) return true;
  if (originMatchers.length === 0) return true;
  return originMatchers.some((matcher) => matcher(origin));
};

app.use(
  cors({
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) return callback(null, true);
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Refresh-Token', 'Cache-Control', 'Pragma'],
    exposedHeaders: ['Authorization'],
  }),
);

fs.mkdirSync(env.uploads.absoluteDir, { recursive: true });

// SePay webhook phải đọc raw body để verify HMAC — mount trước express.json.
app.use(
  '/api/v1/payments/sepay/webhook',
  express.raw({ type: 'application/json', limit: env.bodyLimit }),
);

app.use(express.json({ limit: env.bodyLimit }));
app.use(express.urlencoded({ extended: true, limit: env.bodyLimit }));
app.use(cookieParser());
app.use(
  '/uploads',
  express.static(env.uploads.absoluteDir, {
    fallthrough: true,
    maxAge: env.isProduction ? '7d' : 0,
  }),
);

if (env.nodeEnv !== 'test') {
  app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));
}

app.get('/', (req, res) => {
  res.json({
    code: 200,
    status: true,
    msg: env.appName,
    version: '1.0.0',
    docs: '/api/v1',
  });
});

app.get('/health', (req, res) => {
  res.json({ code: 200, status: true, msg: 'ok', uptime: process.uptime() });
});

app.use('/api/v1', apiRoutes);
app.use('/api', apiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
