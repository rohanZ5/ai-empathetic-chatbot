const jwt = require('jsonwebtoken');
const { app, request, Chat, Journal, startDb, stopDb, resetState, mockAi, createUser } = require('./helpers');

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  await resetState();
  mockAi();
});
afterEach(() => jest.restoreAllMocks());

const PROTECTED = [
  ['post', '/api/chat'],
  ['get', '/api/chats'],
  ['get', '/api/chats/sessions'],
  ['delete', '/api/chats/sessions/some-session'],
  ['post', '/api/journals'],
  ['get', '/api/journals'],
  ['get', '/api/dashboard'],
  ['get', '/api/wellness'],
  ['post', '/api/self-care/complete'],
  ['get', '/api/me'],
  ['patch', '/api/me'],
  ['get', '/api/users/000000000000000000000000/mood-trends'],
];

describe('no token', () => {
  test.each(PROTECTED)('%s %s returns 401', async (method, path) => {
    const res = await request(app)[method](path).send({ text: 'hi' });
    expect(res.status).toBe(401);
  });

  test('a userId in the body without a token is not accepted (no dev bypass)', async () => {
    const victim = await createUser('Victim');
    const res = await request(app).post('/api/journals').send({ userId: victim.id, text: 'Written by nobody.' });
    expect(res.status).toBe(401);
    expect(await Journal.countDocuments()).toBe(0);
  });

  test('a token signed with another secret is rejected', async () => {
    const user = await createUser();
    const forged = jwt.sign({ userId: user.id }, 'not-the-server-secret', { expiresIn: '7d' });
    const res = await request(app).get('/api/journals').set('Authorization', `Bearer ${forged}`);
    expect(res.status).toBe(401);
  });
});

describe("one user cannot reach another user's data", () => {
  let a;
  let b;
  beforeEach(async () => {
    a = await createUser('Alice');
    b = await createUser('Bob');
    await request(app).post('/api/chat').set(b.auth).send({ text: "Bob's private message", sessionId: 'bob-session' });
    await request(app).post('/api/journals').set(b.auth).send({ text: "Bob's private journal." });
  });

  test("mood trends with another user's id returns 403", async () => {
    const res = await request(app).get(`/api/users/${b.id}/mood-trends`).set(a.auth);
    expect(res.status).toBe(403);
  });

  test('mood trends with your own id returns 200 (7 days)', async () => {
    const res = await request(app).get(`/api/users/${a.id}/mood-trends`).set(a.auth);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(7);
  });

  test("asking for another user's chat session returns nothing", async () => {
    const res = await request(app).get('/api/chats?sessionId=bob-session').set(a.auth);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  test("journals list never includes another user's entries, even with ?userId=", async () => {
    const res = await request(app).get(`/api/journals?userId=${b.id}`).set(a.auth);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  test("dashboard counts only your own data", async () => {
    const res = await request(app).get('/api/dashboard').set(a.auth);
    expect(res.status).toBe(200);
    expect(res.body.stats.chatMessages).toBe(0);
    expect(res.body.stats.journalCount).toBe(0);
  });

  test("a body userId is ignored: the entry is saved to the token's user", async () => {
    const res = await request(app).post('/api/journals').set(a.auth).send({ userId: b.id, text: 'Written by Alice.' });
    expect(res.status).toBe(200);
    expect(String(res.body.journal.userId)).toBe(a.id);
    const bobs = await Journal.find({ userId: b.id });
    expect(bobs.map((j) => j.content)).toEqual(["Bob's private journal."]);
  });

  test("deleting another user's session removes nothing", async () => {
    await request(app).delete('/api/chats/sessions/bob-session').set(a.auth);
    expect(await Chat.countDocuments({ userId: b.id, sessionId: 'bob-session' })).toBe(2);
  });
});
