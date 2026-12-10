import env from '../config/env.js';

const REFRESH_COOKIE = 'refresh_token';
const ACCESS_COOKIE = 'access_token';

const baseOptions = () => ({
  httpOnly: true,
  secure: env.cookie.secure,
  sameSite: env.cookie.sameSite,
  domain: env.cookie.domain,
  path: '/',
});

export const setRefreshCookie = (res, token) => {
  res.cookie(REFRESH_COOKIE, token, {
    ...baseOptions(),
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
};

export const clearRefreshCookie = (res) => {
  res.clearCookie(REFRESH_COOKIE, baseOptions());
};

export const setAccessCookie = (res, token) => {
  res.cookie(ACCESS_COOKIE, token, {
    ...baseOptions(),
    maxAge: 60 * 60 * 1000,
  });
};

export const clearAccessCookie = (res) => {
  res.clearCookie(ACCESS_COOKIE, baseOptions());
};

export const getRefreshTokenFromRequest = (req) =>
  req.cookies?.[REFRESH_COOKIE] ||
  req.body?.refresh_token ||
  req.headers?.['x-refresh-token'] ||
  null;

export const getAccessTokenFromRequest = (req) => {
  const header = req.headers?.authorization || req.headers?.Authorization;
  if (header) {
    const value = String(header).trim();
    if (/^bearer\s+/i.test(value)) return value.replace(/^bearer\s+/i, '').trim();
    return value;
  }
  return req.cookies?.[ACCESS_COOKIE] || null;
};

export { REFRESH_COOKIE, ACCESS_COOKIE };
