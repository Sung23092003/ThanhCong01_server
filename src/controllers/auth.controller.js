import * as authService from '../services/auth.service.js';
import {
  clearAccessCookie,
  clearRefreshCookie,
  getRefreshTokenFromRequest,
  setAccessCookie,
  setRefreshCookie,
} from '../utils/cookies.js';
import { serializeAuthPayload } from '../utils/serializers.js';

const applyAuthResponse = (res, result, msg) => {
  const payload = serializeAuthPayload(result.user, result.tokens, { msg });
  setAccessCookie(res, result.tokens.accessToken);
  setRefreshCookie(res, result.tokens.refreshToken);
  return res.status(200).json(payload);
};

export const register = async (req, res) => {
  const result = await authService.register(req.body, req);
  return applyAuthResponse(res, result, 'register.success');
};

export const login = async (req, res) => {
  const result = await authService.login(req.body, req);
  return applyAuthResponse(res, result, 'login.success');
};

export const loginSocial = async (req, res) => {
  const result = await authService.loginSocial(req.body, req);
  return applyAuthResponse(res, result, 'login.success');
};

export const refresh = async (req, res) => {
  const refreshToken = getRefreshTokenFromRequest(req);
  const result = await authService.refresh(refreshToken, req);
  const payload = serializeAuthPayload(result.user, result.tokens, { msg: 'refresh.success' });
  setAccessCookie(res, result.tokens.accessToken);
  setRefreshCookie(res, result.tokens.refreshToken);
  return res.status(200).json(payload);
};

export const logout = async (req, res) => {
  const refreshToken = getRefreshTokenFromRequest(req);
  await authService.logout(refreshToken);
  clearAccessCookie(res);
  clearRefreshCookie(res);
  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'logout.success',
    message: 'logout.success',
  });
};

export const profile = async (req, res) => {
  const result = await authService.getProfile(req.user.uuid);
  return res.status(200).json(result);
};

export const updateProfile = async (req, res) => {
  const result = await authService.updateProfile(req.user.uuid, req.body);
  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'profile.updated',
    message: 'profile.updated',
    ...result,
  });
};

export const changePassword = async (req, res) => {
  const result = await authService.changePassword(req.user.uuid, req.body);
  return res.status(200).json({
    code: 200,
    status: true,
    msg: result.message,
    message: result.message,
  });
};

export const forgotPassword = async (req, res) => {
  const result = await authService.requestPasswordReset(req.body.email);
  return res.status(200).json({
    code: 200,
    status: true,
    ...result,
  });
};

export const resetPassword = async (req, res) => {
  const result = await authService.resetPassword(req.body.token, req.body.password);
  return res.status(200).json({
    code: 200,
    status: true,
    ...result,
  });
};

export default {
  register,
  login,
  loginSocial,
  refresh,
  logout,
  profile,
  updateProfile,
  changePassword,
  forgotPassword,
  resetPassword,
};
