import * as homePageService from '../services/homePage.service.js';

const success = (res, msg, payload = {}, status = 200) =>
  res.status(status).json({
    code: status,
    status: true,
    msg,
    message: msg,
    ...payload,
  });

export const getHomePage = async (req, res) => {
  const result = await homePageService.getHomePage(req.query, req);

  return success(res, 'Lấy thông tin trang chủ thành công', {
    data: result,
    home_page: result,
  });
};

export const updateHomePage = async (req, res) => {
  const result = await homePageService.updateHomePage(req.body, req);

  return success(res, 'Cập nhật trang chủ thành công', {
    data: result,
    home_page: result,
  });
};

export const listAgencyHomePages = async (req, res) => {
  const result = await homePageService.listAgencyHomePages(req.query, req);

  return success(res, 'Lấy danh sách trang chủ đại lý thành công', {
    data: result.pages,
    pages: result.pages,
    home_pages: result.pages,
    pagination: result.pagination,
  });
};

export const addAgencyHomePage = async (req, res) => {
  const result = await homePageService.createAgencyHomePage(req.body, req);

  return success(
    res,
    'Tạo trang chủ đại lý thành công',
    {
      data: result,
      home_page: result,
    },
    201,
  );
};

export const getHomePageTemplates = async (req, res) => {
  const result = await homePageService.getHomePageTemplates(req.query, req);

  return success(res, 'Lấy danh sách mẫu trang chủ thành công', {
    data: result.templates,
    templates: result.templates,
    pagination: result.pagination,
  });
};

export const getHomePageHtml = async (req, res) => {
  const html = await homePageService.getHomePageHtml(req.params.id);
  res.set('Cache-Control', 'no-store');
  return res.type('html').send(html);
};

export const getHomeTemplateHtml = async (req, res) => {
  const html = await homePageService.getHomeTemplateHtml(req.params.id);
  res.set('Cache-Control', 'no-store');
  return res.type('html').send(html);
};

export default {
  getHomePage,
  updateHomePage,
  listAgencyHomePages,
  addAgencyHomePage,
  getHomePageTemplates,
  getHomePageHtml,
  getHomeTemplateHtml,
};
