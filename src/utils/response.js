export const success = (res, data = null, extra = {}, statusCode = 200) =>
  res.status(statusCode).json({
    code: 200,
    status: true,
    msg: 'success',
    ...extra,
    ...(data !== undefined ? { data } : {}),
  });

export const created = (res, data = null, extra = {}) =>
  success(res, data, extra, 201);

export const message = (res, msg = 'success', extra = {}, statusCode = 200) =>
  res.status(statusCode).json({
    code: 200,
    status: true,
    msg,
    ...extra,
  });

export default { success, created, message };
