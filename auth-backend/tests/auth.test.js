const { app, request, User, startDb, stopDb, resetState } = require('./helpers');
const bcrypt = require('bcryptjs');
const { AUTH_MAX_ATTEMPTS } = require('../middleware/security');

beforeAll(startDb);
afterAll(stopDb);
beforeEach(resetState);

const valid = { name: 'River', email: 'river@example.com', password: 'password-123' };

describe('POST /api/register', () => {
  test('valid registration creates the user with a bcrypt (cost 10) hash', async () => {
    const res = await request(app).post('/api/register').send(valid);
    expect(res.status).toBe(201);
    const user = await User.findOne({ email: valid.email });
    expect(user).not.toBeNull();
    expect(user.password).not.toBe(valid.password);
    expect(bcrypt.getRounds(user.password)).toBe(10);
    expect(await bcrypt.compare(valid.password, user.password)).toBe(true);
  });

  test('duplicate email is rejected', async () => {
    await request(app).post('/api/register').send(valid);
    const res = await request(app).post('/api/register').send({ ...valid, name: 'Other' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/already exists/i);
    expect(await User.countDocuments({ email: valid.email })).toBe(1);
  });

  test.each([
    ['name', { email: valid.email, password: valid.password }],
    ['email', { name: valid.name, password: valid.password }],
    ['password', { name: valid.name, email: valid.email }],
  ])('missing %s is rejected', async (_field, body) => {
    const res = await request(app).post('/api/register').send(body);
    expect(res.status).toBe(400);
    expect(await User.countDocuments()).toBe(0);
  });

  test.each(['user@domain', 'user@domain.c', 'not-an-email', 'a b@example.com'])(
    'invalid email format "%s" is rejected on the email field', async (email) => {
      const res = await request(app).post('/api/register').send({ ...valid, email });
      expect(res.status).toBe(400);
      expect(res.body.field).toBe('email');
      expect(await User.countDocuments()).toBe(0);
    }
  );

  test('password shorter than 8 characters is rejected on the password field', async () => {
    const res = await request(app).post('/api/register').send({ ...valid, password: 'short77' });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ field: 'password', error: 'Password must be at least 8 characters.' });
  });

  test('operator object as email is rejected (NoSQL injection)', async () => {
    const res = await request(app).post('/api/register').send({ ...valid, email: { $ne: null } });
    expect(res.status).toBe(400);
    expect(await User.countDocuments()).toBe(0);
  });
});

describe('POST /api/login', () => {
  beforeEach(async () => {
    await request(app).post('/api/register').send(valid);
  });

  test('valid login returns a JWT that expires after 7 days', async () => {
    const res = await request(app).post('/api/login').send({ email: valid.email, password: valid.password });
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(valid.email);
    const payload = JSON.parse(Buffer.from(res.body.token.split('.')[1], 'base64url').toString());
    expect(payload.exp - payload.iat).toBe(7 * 24 * 60 * 60);
  });

  test('wrong password and unknown email give identical responses', async () => {
    const wrong = await request(app).post('/api/login').send({ email: valid.email, password: 'wrong-password' });
    const unknown = await request(app).post('/api/login').send({ email: 'nobody@example.com', password: 'whatever-123' });
    expect(wrong.status).toBe(400);
    expect(wrong.body).toEqual({ error: 'Invalid credentials' });
    expect(unknown.status).toBe(wrong.status);
    expect(unknown.body).toEqual(wrong.body);
  });

  test('injection attempt {"$ne": null} is rejected', async () => {
    const res = await request(app).post('/api/login').send({ email: { $ne: null }, password: { $ne: null } });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Invalid credentials' });
    expect(res.body.token).toBeUndefined();
  });

  test('short passwords are not length-checked at login (older accounts still work)', async () => {
    const res = await request(app).post('/api/login').send({ email: valid.email, password: 'abc' });
    expect(res.body).toEqual({ error: 'Invalid credentials' });
  });

  test(`login is rate-limited after ${AUTH_MAX_ATTEMPTS} attempts per IP`, async () => {
    // beforeEach registered once (that counts against the register limiter only).
    for (let i = 0; i < AUTH_MAX_ATTEMPTS; i += 1) {
      const res = await request(app).post('/api/login').send({ email: valid.email, password: 'wrong-password' });
      expect(res.status).toBe(400);
    }
    const blocked = await request(app).post('/api/login').send({ email: valid.email, password: valid.password });
    expect(blocked.status).toBe(429);
  });
});
