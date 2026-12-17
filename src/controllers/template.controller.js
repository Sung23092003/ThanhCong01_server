import * as templateService from '../services/template.service.js';

const resolveIdentifier = (req) =>
  req.params.id ??
  req.body?.template_id ??
  req.body?.id ??
  req.body?.uuid ??
  req.body?.slug;

export const listTemplates = async (req, res) => {
  const result = await templateService.listTemplates(req.query, { user: req.user });
  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'success',
    data: result.templates,
    templates: result.templates,
    pagination: result.pagination,
  });
};

export const getTemplate = async (req, res) => {
  const template = await templateService.getTemplate(req.params.id, { user: req.user });
  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'success',
    data: template,
  });
};

export const createTemplate = async (req, res) => {
  const template = await templateService.createTemplate(req.body, req.user);
  return res.status(201).json({
    code: 201,
    status: true,
    msg: 'template.created',
    message: 'template.created',
    data: template,
  });
};

export const updateTemplate = async (req, res) => {
  const template = await templateService.updateTemplate(
    resolveIdentifier(req),
    req.body,
    req.user,
  );
  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'template.updated',
    message: 'template.updated',
    data: template,
  });
};

export const updateTemplateStatus = async (req, res) => {
  const template = await templateService.updateTemplateStatus(
    resolveIdentifier(req),
    req.body?.status,
  );
  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'template.updated',
    message: 'template.updated',
    data: template,
  });
};

export const deleteTemplate = async (req, res) => {
  const hasBulk = Array.isArray(req.body?.ids) || Array.isArray(req.body?.uuids);
  const result = hasBulk
    ? await templateService.deleteTemplates(req.body)
    : await templateService.deleteTemplate(resolveIdentifier(req));

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'template.deleted',
    message: 'template.deleted',
    data: result,
  });
};

export const toggleFavorite = async (req, res) => {
  const result = await templateService.toggleFavorite(resolveIdentifier(req), req.user);
  return res.status(200).json({
    code: 200,
    status: true,
    msg: result.is_favorite ? 'template.favorited' : 'template.unfavorited',
    data: result,
  });
};

export default {
  listTemplates,
  getTemplate,
  createTemplate,
  updateTemplate,
  updateTemplateStatus,
  deleteTemplate,
  toggleFavorite,
};
