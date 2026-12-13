/**
 * Request hardening for the SereneMind API gateway:
 * body size limits, NoSQL-injection key stripping, string-type checks and login/register rate limits.
 */
const express = require('express');
const { rateLimit, MemoryStore } = require('express-rate-limit');

// --- Body size limits ---
// Normal JSON bodies (chat, journal, login...) are small. Only PATCH /api/me carries a
// base64 profile photo (the route itself caps it at ~900 KB), so it gets a larger limit.
const DEFAULT_BODY_LIMIT = '100kb';
const PROFILE_BODY_LIMIT = '1mb';
const smallJson = express.json({ limit: DEFAULT_BODY_LIMIT });
const profileJson = express.json({ limit: PROFILE_BODY_LIMIT });

const jsonBodyParser = (req, res, next) =>
  (req.method === 'PATCH' && req.path === '/api/me' ? profileJson : smallJson)(req, res, next);

// --- NoSQL-injection protection ---
// Recursively removes keys that start with "$" (Mongo operators such as $ne, $gt, $where)
// or contain "." (path traversal into nested fields). Returns the number of keys removed.
const stripOperatorKeys = (value) => {
  let removed = 0;
  if (Array.isArray(value)) {
    value.forEach((item) => { removed += stripOperatorKeys(item); });
  } else if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      if (key.startsWith('$') || key.includes('.')) {
        delete value[key];
        removed += 1;
      } else {
        removed += stripOperatorKeys(value[key]);
      }
    }
  }
  return removed;
};

const sanitizeBody = (req, res, next) => {
  if (req.body && typeof req.body === 'object') stripOperatorKeys(req.body);
  next();
};

// Returns an error message if any of `fields` in `source` is not a string, else null.
// With `required`, the string must also be non-empty after trimming.
const checkStrings = (source, fields, { required = true } = {}) => {
  for (const field of fields) {
    const value = source?.[field];
    if (value === undefined && !required) continue;
    if (typeof value !== 'string') return `${field} must be a string`;
    if (required && !value.trim()) return `${field} is required`;
  }
  return null;
};

// Turns body-parser errors (oversized or malformed JSON) into clean JSON responses.
const bodyErrorHandler = (err, req, res, next) => {
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large' });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON body' });
  }
  return next(err);
};

// --- Rate limits on login and register: 10 attempts per 15 minutes per IP ---
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_MAX_ATTEMPTS = 10;
// Counters live in memory (reset when the server restarts). The stores are kept so tests can reset them.
const authStores = [];
const makeAuthLimiter = () => {
  const store = new MemoryStore();
  authStores.push(store);
  return rateLimit({
    store,
    windowMs: AUTH_WINDOW_MS,
    limit: AUTH_MAX_ATTEMPTS,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many attempts. Please try again in 15 minutes.' },
  });
};

// Clears all login/register attempt counters (used by the Jest tests between cases).
const resetAuthRateLimits = () => Promise.all(authStores.map((s) => s.resetAll()));

module.exports = {
  jsonBodyParser,
  sanitizeBody,
  bodyErrorHandler,
  checkStrings,
  stripOperatorKeys,
  loginLimiter: makeAuthLimiter(),
  registerLimiter: makeAuthLimiter(),
  resetAuthRateLimits,
  AUTH_MAX_ATTEMPTS,
  DEFAULT_BODY_LIMIT,
  PROFILE_BODY_LIMIT,
};
