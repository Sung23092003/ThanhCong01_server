import * as invitationService from '../services/invitation.service.js';

const resolveIdentifier = (req) =>
  req.params.id
  ?? req.body?.uuid
  ?? req.body?.id
  ?? req.body?.invitation_id
  ?? req.body?.slug;

const resolveLockIdentifier = (req) =>
  req.body?.uuid
  ?? req.body?.id
  ?? req.body?.slug
  ?? req.params.id;

export const listInvitations = async (req, res) => {
  const result = await invitationService.listInvitations(req.query, {
    actor: req.user,
  });

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Lấy danh sách thiệp mời thành công',
    data: result.invitations,
    invitations: result.invitations,
    pagination: result.pagination,
  });
};

export const getInvitation = async (req, res) => {
  const invitation = await invitationService.getInvitation(req.params.id, {
    actor: req.user,
    query: req.query,
  });

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Lấy thông tin thiệp mời thành công',
    data: invitation,
    invitation,
  });
};

export const createInvitation = async (req, res) => {
  const invitation = await invitationService.createInvitation(req.body, req.user);

  return res.status(201).json({
    code: 201,
    status: true,
    msg: 'Tạo thiệp mời thành công',
    message: 'Tạo thiệp mời thành công',
    data: invitation,
    invitation,
  });
};

export const updateInvitation = async (req, res) => {
  const invitation = await invitationService.updateInvitation(
    resolveIdentifier(req),
    req.body,
    req.user,
  );

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Cập nhật thiệp mời thành công',
    message: 'Cập nhật thiệp mời thành công',
    data: invitation,
    invitation,
  });
};

export const publishInvitation = async (req, res) => {
  const invitation = await invitationService.publishInvitation(
    resolveIdentifier(req),
    req.body,
    req.user,
  );

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Xuất bản thiệp mời thành công',
    message: 'Xuất bản thiệp mời thành công',
    data: invitation,
    invitation,
  });
};

export const deleteInvitation = async (req, res) => {
  const payload = {
    ...req.body,
    uuid: req.body?.uuid ?? req.params.id,
  };
  const result = await invitationService.deleteInvitations(payload, req.user);

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Xóa thiệp mời thành công',
    message: 'Xóa thiệp mời thành công',
    data: result,
    ...result,
  });
};

export const duplicateInvitation = async (req, res) => {
  const invitation = await invitationService.duplicateInvitation(
    resolveIdentifier(req),
    req.user,
  );

  return res.status(201).json({
    code: 201,
    status: true,
    msg: 'Nhân bản thiệp mời thành công',
    message: 'Nhân bản thiệp mời thành công',
    data: invitation,
    invitation,
  });
};

export const getPublicInvitation = async (req, res) => {
  const identifier =
    req.query.slug
    ?? req.query.uuid
    ?? req.query.id
    ?? req.params.slug
    ?? req.params.id;

  const payload = await invitationService.getPublicInvitation(
    identifier,
    req.query,
    req.user,
  );

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Lấy thiệp mời thành công',
    data: payload,
    ...payload,
  });
};

// Lightweight OG payload for the Cloudflare Worker: GET ?slug=... (or uuid/id).
export const getInvitationOg = async (req, res) => {
  const identifier =
    req.query.slug
    ?? req.query.uuid
    ?? req.query.id
    ?? req.params.slug
    ?? req.params.id;

  const og = await invitationService.getInvitationOg(identifier, req.user);

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Lấy thông tin Open Graph thành công',
    data: og,
    og,
  });
};

export const checkInvitationLock = async (req, res) => {
  const result = await invitationService.checkInvitationLock(
    resolveLockIdentifier(req),
    req.user,
  );

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Kiểm tra khóa thiệp mời thành công',
    data: result,
    ...result,
  });
};

export const acquireInvitationLock = async (req, res) => {
  const result = await invitationService.acquireInvitationLock(
    resolveLockIdentifier(req),
    req.body?.editor_id,
    req.user,
  );

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Khóa thiệp mời để chỉnh sửa thành công',
    data: result,
    ...result,
  });
};

export const refreshInvitationLock = async (req, res) => {
  const result = await invitationService.refreshInvitationLock(
    resolveLockIdentifier(req),
    req.body?.editor_id,
    req.user,
  );

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Gia hạn khóa thiệp mời thành công',
    data: result,
    ...result,
  });
};

export const unlockInvitation = async (req, res) => {
  const result = await invitationService.unlockInvitation(
    resolveLockIdentifier(req),
    req.user,
  );

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Mở khóa thiệp mời thành công',
    data: result,
    ...result,
  });
};

export const getInvitationVersions = async (req, res) => {
  const versions = await invitationService.getInvitationVersions(req.params.id, {
    actor: req.user,
    includeContent: req.query.include_content ?? req.query.with_content,
  });

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Lấy lịch sử phiên bản thành công',
    data: versions,
    versions,
  });
};

export const restoreInvitationVersion = async (req, res) => {
  const invitation = await invitationService.restoreInvitationVersion(
    req.params.id,
    req.body?.version_number ?? req.params.versionNumber,
    req.user,
  );

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Khôi phục phiên bản thiệp mời thành công',
    data: invitation,
    invitation,
  });
};

export default {
  listInvitations,
  getInvitation,
  createInvitation,
  updateInvitation,
  publishInvitation,
  deleteInvitation,
  duplicateInvitation,
  getPublicInvitation,
  getInvitationOg,
  checkInvitationLock,
  acquireInvitationLock,
  refreshInvitationLock,
  unlockInvitation,
  getInvitationVersions,
  restoreInvitationVersion,
};
