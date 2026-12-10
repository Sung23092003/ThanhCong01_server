import * as guestListService from '../services/guestList.service.js';

export const listGuestLists = async (req, res) => {
  const result = await guestListService.listGuestLists(req.params.id, req.user);
  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Lấy danh sách khách mời thành công',
    message: 'Lấy danh sách khách mời thành công',
    data: result.guestLists,
    guest_lists: result.guestLists,
    invitation: result.invitation,
  });
};

export const getGuestList = async (req, res) => {
  const result = await guestListService.getGuestList(req.params.uuid, req.user);
  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Lấy thông tin danh sách thành công',
    message: 'Lấy thông tin danh sách thành công',
    data: result.guestList,
    guest_list: result.guestList,
    invitation: result.invitation,
  });
};

export const createGuestList = async (req, res) => {
  const result = await guestListService.createGuestList(
    req.params.id,
    req.body,
    req.user,
  );
  return res.status(201).json({
    code: 201,
    status: true,
    msg: 'Tạo danh sách khách mời thành công',
    message: 'Tạo danh sách khách mời thành công',
    data: { guest_list: result.guestList },
    guest_list: result.guestList,
    invitation: result.invitation,
  });
};

export const updateGuestList = async (req, res) => {
  const result = await guestListService.updateGuestList(
    req.params.uuid,
    req.body,
    req.user,
  );
  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Cập nhật danh sách thành công',
    message: 'Cập nhật danh sách thành công',
    data: { guest_list: result.guestList },
    guest_list: result.guestList,
    invitation: result.invitation,
  });
};

export const updateGuestListStatus = async (req, res) => {
  const result = await guestListService.updateGuestListStatus(
    req.params.uuid,
    req.body,
    req.user,
  );
  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Cập nhật trạng thái danh sách thành công',
    message: 'Cập nhật trạng thái danh sách thành công',
    data: { guest_list: result.guestList },
    guest_list: result.guestList,
    invitation: result.invitation,
  });
};

export const deleteGuestList = async (req, res) => {
  const result = await guestListService.deleteGuestList(req.params.uuid, req.user);
  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Xóa danh sách thành công',
    message: 'Xóa danh sách thành công',
    data: { guest_list: result.guestList },
    guest_list: result.guestList,
  });
};

export const resolvePublicGuestList = async (req, res) => {
  const result = await guestListService.resolvePublicGuestList(req.query);
  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Lấy thông tin danh sách thành công',
    message: 'Lấy thông tin danh sách thành công',
    data: {
      invitation: result.invitation,
      guest_list: result.guestList,
    },
    invitation: result.invitation,
    guest_list: result.guestList,
  });
};

export default {
  listGuestLists,
  getGuestList,
  createGuestList,
  updateGuestList,
  updateGuestListStatus,
  deleteGuestList,
  resolvePublicGuestList,
};
