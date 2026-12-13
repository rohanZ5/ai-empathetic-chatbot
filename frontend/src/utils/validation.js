// Registration rules. The server enforces the same ones in auth-backend/utils/validation.js: keep in sync.

// name@domain.tld: no spaces or extra "@", the domain needs at least one dot, and the last part is 2+ letters.
export const EMAIL_PATTERN = /^[^\s@]+@(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}$/;
export const MIN_PASSWORD_LENGTH = 8;

/** Returns an object of field -> message for every invalid field ({} when the form is valid). */
export const validateRegistration = ({ alias, email, password }) => {
  const errors = {};
  if (!alias.trim()) errors.alias = 'Please enter an alias.';
  if (!email.trim()) errors.email = 'Please enter your email address.';
  else if (!EMAIL_PATTERN.test(email.trim())) errors.email = 'Please enter a valid email address, like name@example.com.';
  if (password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return errors;
};
