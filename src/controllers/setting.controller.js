import { getMaintenance, updateMaintenance } from '../services/setting.service.js';

export const getMaintenanceStatus = async (req, res) => {
  const data = await getMaintenance();
  res.json({ code: 200, status: true, data });
};

export const updateMaintenanceStatus = async (req, res) => {
  const data = await updateMaintenance(req.body || {});
  res.json({ code: 200, status: true, msg: 'maintenance.updated', data });
};
