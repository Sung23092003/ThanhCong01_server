import * as categoryService from '../services/category.service.js';

const resolveIdentifier = (req) =>
  req.params.id ??
  req.body?.id ??
  req.body?.uuid ??
  req.body?.slug;

export const listCategories = async (req, res) => {
  const result = await categoryService.listCategories(req.query);
  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'success',
    data: result.categories,
    categories: result.categories,
    pagination: result.pagination,
  });
};

export const getCategory = async (req, res) => {
  const category = await categoryService.getCategory(req.params.id);
  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'success',
    data: category,
  });
};

export const createCategory = async (req, res) => {
  const category = await categoryService.createCategory(req.body);
  return res.status(201).json({
    code: 201,
    status: true,
    msg: 'category.created',
    message: 'category.created',
    data: category,
  });
};

export const updateCategory = async (req, res) => {
  const category = await categoryService.updateCategory(resolveIdentifier(req), req.body);
  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'category.updated',
    message: 'category.updated',
    data: category,
  });
};

export const deleteCategory = async (req, res) => {
  const result = await categoryService.deleteCategory(resolveIdentifier(req));
  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'category.deleted',
    message: 'category.deleted',
    data: result,
  });
};

export default {
  listCategories,
  getCategory,
  createCategory,
  updateCategory,
  deleteCategory,
};
