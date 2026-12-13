const { app, request, User, startDb, stopDb, resetState, createUser, localDate } = require('./helpers');

beforeAll(startDb);
afterAll(stopDb);
let user;
beforeEach(async () => {
  await resetState();
  user = await createUser();
});

// Logging a self-care practice is an activity that runs the streak update (no AI call involved).
async function activityWithLastActive(lastActiveDate, streakCount) {
  await User.updateOne({ _id: user.id }, { lastActiveDate, streakCount, points: 0 });
  const res = await request(app).post('/api/self-care/complete').set(user.auth);
  expect(res.status).toBe(200);
  return User.findById(user.id);
}

describe('daily streak', () => {
  test('active yesterday: streak goes up by 1 (+5 bonus points)', async () => {
    const fresh = await activityWithLastActive(localDate(-1), 4);
    expect(fresh.streakCount).toBe(5);
    expect(fresh.lastActiveDate).toBe(localDate(0));
    expect(fresh.points).toBe(15 + 5 + 30); // self-care 15 + streak bonus 5 + "3-day streak" achievement 30
  });

  test('last active earlier than yesterday: streak resets to 1', async () => {
    const fresh = await activityWithLastActive(localDate(-3), 9);
    expect(fresh.streakCount).toBe(1);
    expect(fresh.lastActiveDate).toBe(localDate(0));
  });

  test('already active today: streak does not change', async () => {
    const fresh = await activityWithLastActive(localDate(0), 4);
    expect(fresh.streakCount).toBe(4);
  });

  test('first activity ever: streak starts at 1', async () => {
    const fresh = await activityWithLastActive('', 0);
    expect(fresh.streakCount).toBe(1);
  });
});
