import { validationError } from '../utils/errors.js';

export const validate = (schema, source = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[source]);

  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
      code: issue.code,
    }));
    return next(validationError('validation.error', details));
  }

  req[source] = result.data;
  return next();
};

export default validate;
