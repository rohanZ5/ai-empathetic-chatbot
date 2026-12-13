const { app, request, User, Journal, startDb, stopDb, resetState, mockAi, createUser, localDate } = require('./helpers');

beforeAll(startDb);
afterAll(stopDb);
let user;
let ai;
beforeEach(async () => {
  await resetState();
  ai = mockAi();
  user = await createUser();
});
afterEach(() => jest.restoreAllMocks());

describe('POST /api/journals', () => {
  test.each([
    ['empty text', { text: '' }],
    ['whitespace only', { text: '   \n ' }],
    ['missing text', {}],
    ['non-string text', { text: 42 }],
  ])('%s is rejected', async (_label, body) => {
    const res = await request(app).post('/api/journals').set(user.auth).send(body);
    expect(res.status).toBe(400);
    expect(await Journal.countDocuments()).toBe(0);
    expect(ai).not.toHaveBeenCalled();
  });

  test('a valid entry is saved with the AI summary and reflection, and awards points', async () => {
    const res = await request(app).post('/api/journals').set(user.auth).send({ text: 'Today I went for a long walk.' });
    expect(res.status).toBe(200);
    expect(res.body.aiReflection).toBe('A gentle summary.');
    expect(res.body.reflection_prompt).toBe('What helped today?');

    const saved = await Journal.findOne({ userId: user.id });
    expect(saved.content).toBe('Today I went for a long walk.');
    expect(saved.dateString).toBe(localDate(0));
    expect(saved.reflectionPrompt).toBe('What helped today?');

    // First activity of the day: +2 (new streak) + 8 (journal entry) + 25 ("first journal" achievement).
    const fresh = await User.findById(user.id);
    expect(fresh.points).toBe(2 + 8 + 25);
    expect(fresh.unlockedAchievements).toContain('first_journal');
  });

  test('a second save on the same day updates that entry instead of creating a new one', async () => {
    const first = await request(app).post('/api/journals').set(user.auth).send({ text: 'Morning version.' });
    const pointsAfterFirst = (await User.findById(user.id)).points;
    const second = await request(app).post('/api/journals').set(user.auth).send({ text: 'Evening version.' });

    expect(second.status).toBe(200);
    expect(String(second.body.journal._id)).toBe(String(first.body.journal._id));
    const entries = await Journal.find({ userId: user.id });
    expect(entries).toHaveLength(1);
    expect(entries[0].content).toBe('Evening version.');
    // Same day: no streak change and no new achievement, just the entry's 8 points.
    expect((await User.findById(user.id)).points).toBe(pointsAfterFirst + 8);
  });

  test('the database itself enforces one entry per user per day', async () => {
    await Journal.create({ userId: user.id, dateString: '2026-01-01', content: 'one' });
    await expect(Journal.create({ userId: user.id, dateString: '2026-01-01', content: 'two' })).rejects.toThrow(/duplicate key/);
  });

  test('a crisis flag from the AI service is stored on the entry', async () => {
    jest.restoreAllMocks();
    mockAi({ journal: { summary: 'Helpline message', reflection_prompt: '', crisis: true } });
    const res = await request(app).post('/api/journals').set(user.auth).send({ text: 'A very hard day.' });
    expect(res.body.crisis).toBe(true);
    expect((await Journal.findOne({ userId: user.id })).crisis).toBe(true);
  });
});
