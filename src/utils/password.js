const PASSWORD_RULES = [
  { test: (value) => value.length >= 8, message: 'password.too.short' },
  { test: (value) => /[a-z]/.test(value), message: 'password.missing.lowercase' },
  { test: (value) => /[A-Z]/.test(value), message: 'password.missing.uppercase' },
  { test: (value) => /\d/.test(value), message: 'password.missing.number' },
  { test: (value) => /[@$!%*?&]/.test(value), message: 'password.missing.special' },
];

export const validatePasswordStrength = (password) => {
  const value = String(password || '');
  for (const rule of PASSWORD_RULES) {
    if (!rule.test(value)) {
      return { valid: false, message: rule.message };
    }
  }
  return { valid: true };
};

export const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

export const normalizeUserName = (value) =>
  String(value || '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 100);

export const userNameFromEmail = (email) => {
  const localPart = normalizeEmail(email).split('@')[0] || 'user';
  return normalizeUserName(localPart) || 'user';
};

export default { validatePasswordStrength, normalizeEmail, normalizeUserName, userNameFromEmail };
