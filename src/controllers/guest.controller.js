import * as guestService from '../services/guest.service.js';
import { getInvitationIdentifier } from '../services/guestInteraction.service.js';

const resolveInvitationIdentifier = (req) =>
  req.params.id
  ?? getInvitationIdentifier(req.body || {}, req.query || {});

export const listGuests = async (req, res) => {
  const result = await guestService.listGuests(
    resolveInvitationIdentifier(req),
    req.query,
    req.user,
  );

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Lấy danh sách khách mời thành công',
    message: 'Lấy danh sách khách mời thành công',
    data: result.guests,
    guests: result.guests,
    invitation: result.invitation,
    stats: result.stats,
    pagination: result.pagination,
  });
};

export const getGuest = async (req, res) => {
  const result = await guestService.getGuest(req.params.id, req.user);

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Lấy thông tin khách mời thành công',
    message: 'Lấy thông tin khách mời thành công',
    data: result.guest,
    guest: result.guest,
    invitation: result.invitation,
  });
};

export const createGuest = async (req, res) => {
  const result = await guestService.createGuest(
    resolveInvitationIdentifier(req),
    req.body,
    req.user,
  );

  return res.status(201).json({
    code: 201,
    status: true,
    msg: 'Thêm khách mời thành công',
    message: 'Thêm khách mời thành công',
    data: result.guest,
    guest: result.guest,
    invitation: result.invitation,
  });
};

export const updateGuest = async (req, res) => {
  const result = await guestService.updateGuest(req.params.id, req.body, req.user);

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Cập nhật khách mời thành công',
    message: 'Cập nhật khách mời thành công',
    data: result.guest,
    guest: result.guest,
    invitation: result.invitation,
  });
};

export const deleteGuest = async (req, res) => {
  const result = await guestService.deleteGuest(req.params.id, req.user);

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Xóa khách mời thành công',
    message: 'Xóa khách mời thành công',
    data: result,
    ...result,
  });
};

export const bulkDeleteGuests = async (req, res) => {
  const result = await guestService.bulkDeleteGuests(req.body, req.user);

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Xóa khách mời thành công',
    message: 'Xóa khách mời thành công',
    data: result,
    ...result,
  });
};

export const importGuests = async (req, res) => {
  const result = await guestService.importGuests(
    resolveInvitationIdentifier(req),
    req.body,
    req.user,
  );

  return res.status(200).json({
    code: 200,
    status: true,
    msg: `Đã nhập ${result.imported} khách mời`,
    message: `Đã nhập ${result.imported} khách mời`,
    data: result.guests,
    guests: result.guests,
    imported: result.imported,
    skipped: result.skipped,
    total: result.total,
    errors: result.errors,
    invitation: result.invitation,
  });
};

export const exportGuests = async (req, res) => {
  const result = await guestService.exportGuests(
    resolveInvitationIdentifier(req),
    req.query,
    req.user,
  );

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Xuất danh sách khách mời thành công',
    message: 'Xuất danh sách khách mời thành công',
    data: result.guests,
    guests: result.guests,
    invitation: result.invitation,
    stats: result.stats,
    total: result.total,
  });
};

export default {
  listGuests,
  getGuest,
  createGuest,
  updateGuest,
  deleteGuest,
  bulkDeleteGuests,
  importGuests,
  exportGuests,
};
