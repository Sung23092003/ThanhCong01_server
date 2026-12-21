import * as mediaService from '../services/media.service.js';

export const presignUpload = async (req, res) => {
  const result = await mediaService.presignUpload(req.body, req.user, req);

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Tạo đường dẫn tải file thành công',
    data: result,
    ...result,
  });
};

export const receiveUpload = async (req, res) => {
  const file = await mediaService.receiveUpload(
    req.params.token,
    req.body,
    req.headers,
    req,
  );

  return res.status(200).json({
    code: 200,
    msg: 'Tải file lên thành công',
    data: file,
    ...file,
    status: true,
  });
};

export const confirmUpload = async (req, res) => {
  const file = await mediaService.confirmUpload(req.body, req.user, req);

  return res.status(200).json({
    code: 200,
    msg: 'Xác nhận tải file thành công',
    data: file,
    ...file,
    status: true,
  });
};

export const listFiles = async (req, res) => {
  const result = await mediaService.listFiles(req.query, req.user, req);

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Lấy danh sách file thành công',
    data: result.files,
    files: result.files,
    pagination: result.pagination,
  });
};

export const listFolders = async (req, res) => {
  const folders = await mediaService.listFolders(
    req.query.parent ?? req.query.folder ?? '',
    {
      actor: req.user,
      userUuid: req.query.user_uuid || req.query.uploaded_by_uuid || '',
    },
  );

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Lấy danh sách thư mục thành công',
    data: folders,
    folders,
  });
};

export const createFolder = async (req, res) => {
  const folder = await mediaService.createFolder(req.body?.folder);

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Tạo thư mục thành công',
    data: folder,
    ...folder,
  });
};

export const renameFolder = async (req, res) => {
  const oldFolder =
    req.body?.old_folder
    ?? req.body?.oldFolder
    ?? req.body?.old_path
    ?? req.body?.from;
  const newFolder =
    req.body?.new_folder
    ?? req.body?.newFolder
    ?? req.body?.new_path
    ?? req.body?.to;

  const folder = await mediaService.renameFolder(oldFolder, newFolder);

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Đổi tên thư mục thành công',
    data: folder,
    ...folder,
  });
};

export const deleteFolder = async (req, res) => {
  const result = await mediaService.deleteFolder(req.body?.folder);

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Xóa thư mục thành công',
    data: result,
    ...result,
  });
};

export const deleteFile = async (req, res) => {
  const result = await mediaService.deleteFile(req.body?.file_key, req.user);

  return res.status(200).json({
    code: 200,
    status: true,
    msg: 'Xóa file thành công',
    data: result,
    ...result,
  });
};

export default {
  presignUpload,
  receiveUpload,
  confirmUpload,
  listFiles,
  listFolders,
  createFolder,
  renameFolder,
  deleteFolder,
  deleteFile,
};
