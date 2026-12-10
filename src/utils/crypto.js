import crypto from 'node:crypto';

export const sha256 = (value) =>
  crypto.createHash('sha256').update(String(value)).digest('hex');

export const randomToken = (bytes = 48) =>
  crypto.randomBytes(bytes).toString('hex');

export const uuid = () => crypto.randomUUID();

export const randomSuffix = (length = 4) =>
  crypto.randomBytes(Math.ceil(length / 2)).toString('hex').slice(0, length);

export default { sha256, randomToken, uuid, randomSuffix };
