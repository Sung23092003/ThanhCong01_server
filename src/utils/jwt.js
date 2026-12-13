import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import { sha256 } from './crypto.js';

export const signAccessToken = (user, roleSlugs = []) =>
  jwt.sign(
    {
      sub: user.uuid,
      uuid: user.uuid,
      user_name: user.user_name,
      email: user.email,
      active: Boolean(user.is_active),
      roles: roleSlugs,
      type: 'access',
    },
    env.jwt.secret,
    {
      expiresIn: env.jwt.expiresIn,
      issuer: 'nhathieponline-wedding',
      audience: 'nhathieponline-wedding-client',
    },
  );

export const signRefreshToken = (user, jti = null) =>
  jwt.sign(
    {
      sub: user.uuid,
      uuid: user.uuid,
      jti,
      type: 'refresh',
    },
    env.jwt.refreshSecret,
    {
      expiresIn: env.jwt.refreshExpiresIn,
      issuer: 'nhathieponline-wedding',
      audience: 'nhathieponline-wedding-client',
    },
  );

export const verifyAccessToken = (token) =>
  jwt.verify(token, env.jwt.secret, {
    issuer: 'nhathieponline-wedding',
    audience: 'nhathieponline-wedding-client',
  });

export const verifyRefreshToken = (token) =>
  jwt.verify(token, env.jwt.refreshSecret, {
    issuer: 'nhathieponline-wedding',
    audience: 'nhathieponline-wedding-client',
  });

export const hashToken = (token) => sha256(token);

export const getTokenExpiry = (token) => {
  const decoded = jwt.decode(token);
  return decoded?.exp ? new Date(decoded.exp * 1000) : null;
};

export default {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  hashToken,
  getTokenExpiry,
};
