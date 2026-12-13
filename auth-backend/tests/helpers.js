/**
 * Shared Jest helpers: an in-memory MongoDB per test file, a mocked AI service (no Flask/Ollama),
 * and shortcuts for creating users. The real database and services are never touched.
 */
// Must be set before server.js is required (it refuses to start without a secret).
// dotenv never overrides an existing variable, so auth-backend/.env is not used by the tests.
process.env.JWT_SECRET = 'jest-test-secret';

const mongoose = require('mongoose');
const axios = require('axios');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../server');
const User = require('../models/User');
const Chat = require('../models/Chat');
const Journal = require('../models/Journal');
const { resetAuthRateLimits } = require('../middleware/security');

let mongod;

async function startDb() {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all([User.init(), Chat.init(), Journal.init()]); // build indexes (incl. unique ones)
}

async function stopDb() {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
}

async function resetState() {
  await Promise.all([User.deleteMany({}), Chat.deleteMany({}), Journal.deleteMany({})]);
  await resetAuthRateLimits();
}

/**
 * Replaces the AI service (axios.post to Flask). `chat` and `journal` are the JSON bodies Flask
 * would return; every call is recorded in the returned spy (spy.mock.calls: [url, body]).
 */
function mockAi({ chat = {}, journal = {} } = {}) {
  return jest.spyOn(axios, 'post').mockImplementation(async (url) => {
    if (url.endsWith('/chat')) {
      return { data: { bot_response: 'I hear you.', crisis: false, emotions: [{ label: 'neutral', score: 0.9 }], secondary_emotions: [], ...chat } };
    }
    if (url.endsWith('/journal_insight')) {
      return { data: { summary: 'A gentle summary.', reflection_prompt: 'What helped today?', crisis: false, emotions: [{ label: 'joy', score: 0.9 }], secondary_emotions: [], ...journal } };
    }
    throw new Error(`Unexpected AI call: ${url}`);
  });
}

let userCounter = 0;
/** Registers a new user and logs in. Returns { token, id, email, password, auth } (auth = header object). */
async function createUser(name = 'Test User') {
  userCounter += 1;
  const email = `user${userCounter}-${Date.now()}@example.com`;
  const password = 'password-123';
  const reg = await request(app).post('/api/register').send({ name, email, password });
  if (reg.status !== 201) throw new Error(`register failed: ${reg.status} ${JSON.stringify(reg.body)}`);
  const login = await request(app).post('/api/login').send({ email, password });
  if (login.status !== 200) throw new Error(`login failed: ${login.status} ${JSON.stringify(login.body)}`);
  await resetAuthRateLimits(); // creating users shouldn't use up the tests' rate-limit budget
  return { token: login.body.token, id: login.body.user.id, email, password, auth: { Authorization: `Bearer ${login.body.token}` } };
}

/** Local calendar date (YYYY-MM-DD) `offsetDays` from today, computed the same way as server.js. */
function localDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toLocaleDateString('en-CA');
}

module.exports = { app, request, User, Chat, Journal, startDb, stopDb, resetState, mockAi, createUser, localDate };
