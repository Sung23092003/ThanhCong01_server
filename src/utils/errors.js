export class AppError extends Error {
  constructor(message, status = 500, options = {}) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = options.code ?? status;
    this.msg = options.msg ?? message;
    this.err = options.err;
    this.details = options.details;
    this.owner = options.owner;
    this.slug = options.slug;
    this.expose = options.expose ?? status < 500;
    Error.captureStackTrace?.(this, AppError);
  }
}

export const badRequest = (msg = 'bad.request', details) =>
  new AppError(msg, 400, { msg, details });

export const unauthorized = (msg = 'invalid.token') =>
  new AppError(msg, 401, { msg });

export const forbidden = (msg = 'forbidden') =>
  new AppError(msg, 403, { msg });

export const notFound = (msg = 'not.found') =>
  new AppError(msg, 404, { msg });

export const conflict = (msg = 'already.exists', err) =>
  new AppError(msg, 409, { msg, err });

export const validationError = (msg = 'validation.error', details) =>
  new AppError(msg, 422, { msg, details });

export default AppError;
