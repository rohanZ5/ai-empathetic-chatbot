/**
 * Registration rules. The frontend repeats them in frontend/src/utils/validation.js: keep in sync.
 * Applied on register only (login accepts any string, so older accounts can still sign in).
 */

// name@domain.tld: no spaces or extra "@", the domain needs at least one dot, and the last part
// is 2+ letters. Rejects "user@domain", "user@domain.c" and "user@domain..com".
const EMAIL_PATTERN = /^[^\s@]+@(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}$/;
const MIN_PASSWORD_LENGTH = 8;

const EMAIL_ERROR = 'Please enter a valid email address, like name@example.com.';
const PASSWORD_ERROR = `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;

// Returns { field, error } for the first invalid field, or null if the registration is valid.
const validateRegistration = ({ email, password }) => {
  if (!EMAIL_PATTERN.test(email)) return { field: 'email', error: EMAIL_ERROR };
  if (password.length < MIN_PASSWORD_LENGTH) return { field: 'password', error: PASSWORD_ERROR };
  return null;
};

module.exports = { EMAIL_PATTERN, MIN_PASSWORD_LENGTH, EMAIL_ERROR, PASSWORD_ERROR, validateRegistration };
