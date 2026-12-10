import rateLimit from 'express-rate-limit';
import env from '../config/env.js';

export const authRateLimiter = rateLimit({
  windowMs: env.security.authRateLimitWindowMs,
  max: env.nodeEnv === 'test' ? 10000 : env.security.authRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.nodeEnv === 'test',
  handler: (req, res) => {
    res.status(429).json({
      code: 429,
      status: false,
      msg: 'too.many.requests',
      message: 'too.many.requests',
    });
  },
});

export default authRateLimiter;
