import * as guestInteractionService from '../services/guestInteraction.service.js';

export const createWish = async (req, res) => {
  const wish = await guestInteractionService.createWish(req.body, req.user);

  return res.status(201).json({
    code: 201,
    status: true,
    msg: 'Gửi lời chúc thành công',
    message: 'Gửi lời chúc thành công',
    data: wish,
    wish,
  });
};

export const createRsvp = async (req, res) => {
  const rsvp = await guestInteractionService.createRsvp(req.body, req.user);

  return res.status(201).json({
    code: 201,
    status: true,
    msg: 'Gửi xác nhận tham dự thành công',
    message: 'Gửi xác nhận tham dự thành công',
    data: rsvp,
    rsvp,
  });
};

export const listRsvpAdmin = async (req, res) => {
  const result = await guestInteractionService.listRsvpAdmin(req.query, req.user);

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Lấy danh sách RSVP thành công',
    data: result.groups,
    rsvps: result.groups,
    stats: result.stats,
    pagination: result.pagination,
  });
};

export const listWishesAdmin = async (req, res) => {
  const result = await guestInteractionService.listWishesAdmin(req.query, req.user);

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Lấy danh sách lời chúc thành công',
    data: result.groups,
    wishes: result.groups,
    stats: result.stats,
    pagination: result.pagination,
  });
};

export const deleteRsvpAdmin = async (req, res) => {
  const result = await guestInteractionService.deleteRsvpAdmin(req.body, req.user);

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Xóa RSVP thành công',
    message: 'Xóa RSVP thành công',
    data: result,
    ...result,
  });
};

export const deleteWishesAdmin = async (req, res) => {
  const result = await guestInteractionService.deleteWishesAdmin(req.body, req.user);

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Xóa lời chúc thành công',
    message: 'Xóa lời chúc thành công',
    data: result,
    ...result,
  });
};
