import { AppError } from '../utils/errors.js';

export const notFoundHandler = (req, res, next) => {
  next(new AppError('route.not.found', 404, { msg: 'route.not.found' }));
};

export const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  let error = err;

  if (!(error instanceof AppError)) {
    if (error?.type === 'entity.too.large' || error?.name === 'PayloadTooLargeError') {
      error = new AppError('file.too.large', 413, {
        msg: 'file.too.large',
        expose: true,
      });
    } else if (error?.name === 'SequelizeUniqueConstraintError') {
      const field = error.errors?.[0]?.path || '';
      const value = error.errors?.[0]?.value || '';
      error = new AppError('already.exists', 409, {
        msg: 'already.exists',
        err: value || field,
        details: error.errors?.map((item) => ({ field: item.path, message: item.message })),
      });
    } else if (error?.name === 'SequelizeValidationError') {
      error = new AppError('validation.error', 422, {
        msg: 'validation.error',
        details: error.errors?.map((item) => ({ field: item.path, message: item.message })),
      });
    } else if (error?.name === 'SequelizeForeignKeyConstraintError') {
      error = new AppError('invalid.reference', 400, { msg: 'invalid.reference' });
    } else {
      error = new AppError(error?.message || 'internal.server.error', 500, {
        msg: error?.message || 'internal.server.error',
        expose: false,
      });
    }
  }

  const status = error.status || 500;
  const isServerError = status >= 500;

  if (isServerError) {
    console.error('[API ERROR]', err);
  }

  const body = {
    code: error.code ?? status,
    status: false,
    msg: error.msg || error.message || 'error',
    message: error.msg || error.message || 'error',
  };

  if (error.err !== undefined) body.err = error.err;
  if (error.owner !== undefined) body.owner = error.owner;
  if (error.slug !== undefined) body.slug = error.slug;
  if (error.details !== undefined) body.errors = error.details;
  if (!isServerError && error.expose === false) {
    body.msg = 'error';
    body.message = 'error';
  }

  return res.status(status).json(body);
};

export default errorHandler;
