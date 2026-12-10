import { z } from 'zod';

const sizeValue = z.union([z.number(), z.string()]).optional().nullable();
const folderValue = z.string().max(500).optional().nullable();
const nameValue = z.string().max(500).optional().nullable();

export const presignUploadSchema = z
  .object({
    name: nameValue,
    ext: z.string().max(20).optional().nullable(),
    folder: folderValue,
    size: sizeValue,
    mime_type: z.string().max(120).optional().nullable(),
  })
  .passthrough();

export const confirmUploadSchema = z
  .object({
    file_key: z.string().min(1).max(1000),
    name: nameValue,
  })
  .passthrough();

export const listFilesSchema = z
  .object({
    folder: folderValue,
    path: folderValue,
    from: z.union([z.number(), z.string()]).optional(),
    to: z.union([z.number(), z.string()]).optional(),
    page: z.union([z.number(), z.string()]).optional(),
    limit: z.union([z.number(), z.string()]).optional(),
  })
  .passthrough();

export const createFolderSchema = z
  .object({
    folder: z.string().min(1).max(500),
  })
  .passthrough();

export const renameFolderSchema = z
  .object({
    old_folder: z.string().max(500).optional().nullable(),
    oldFolder: z.string().max(500).optional().nullable(),
    old_path: z.string().max(500).optional().nullable(),
    from: z.string().max(500).optional().nullable(),
    new_folder: z.string().max(500).optional().nullable(),
    newFolder: z.string().max(500).optional().nullable(),
    new_path: z.string().max(500).optional().nullable(),
    to: z.string().max(500).optional().nullable(),
  })
  .passthrough();

export const deleteFolderSchema = z
  .object({
    folder: z.string().min(1).max(500),
  })
  .passthrough();

export const deleteFileSchema = z
  .object({
    file_key: z.string().min(1).max(1000),
  })
  .passthrough();

export default {
  presignUploadSchema,
  confirmUploadSchema,
  listFilesSchema,
  createFolderSchema,
  renameFolderSchema,
  deleteFolderSchema,
  deleteFileSchema,
};
