import * as announcementService from '../services/announcement.service.js';

export const getActiveAnnouncement = async (req, res) => {
  const data = await announcementService.getActiveAnnouncement();
  res.json({ code: 200, status: true, data });
};

export const listAnnouncements = async (req, res) => {
  const data = await announcementService.listAnnouncements();
  res.json({ code: 200, status: true, data });
};

export const createAnnouncement = async (req, res) => {
  const actorId = req.user?.id ?? req.user?.user_id ?? null;
  const data = await announcementService.createAnnouncement(req.body || {}, actorId);
  res.json({ code: 200, status: true, msg: 'announcement.created', data });
};

export const updateAnnouncement = async (req, res) => {
  const data = await announcementService.updateAnnouncement(req.params.id, req.body || {});
  res.json({ code: 200, status: true, msg: 'announcement.updated', data });
};

export const deleteAnnouncement = async (req, res) => {
  const data = await announcementService.deleteAnnouncement(req.params.id);
  res.json({ code: 200, status: true, msg: 'announcement.deleted', data });
};
