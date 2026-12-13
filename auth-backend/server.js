// Configuration comes from environment variables, optionally set in auth-backend/.env
// (see .env.example). Real environment variables take precedence over the file.
require('dotenv').config({ path: require('path').join(__dirname, '.env'), quiet: true });
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const axios = require('axios');

// --- DATABASE BLUEPRINTS ---
const User = require('./models/User');
const Chat = require('./models/Chat');
const Journal = require('./models/Journal');
const {
  scoreEmotion,
  bandForScore,
  displayEmotion,
  dominantFromList,
  selfCareForEmotion,
  insightForTrend,
  buildAchievements,
  streakMilestones,
  ACHIEVEMENT_DEFS,
  normalizeEmotion,
} = require('./utils/mood');
const {
  jsonBodyParser,
  sanitizeBody,
  bodyErrorHandler,
  checkStrings,
  loginLimiter,
  registerLimiter,
} = require('./middleware/security');
const { validateRegistration } = require('./utils/validation');

// Secret key for login tokens: must come from the environment (auth-backend/.env).
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error('❌ JWT_SECRET is not set. Add it to auth-backend/.env (see Phase 3 .env.example) and restart.');
  process.exit(1);
}
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';
const PORT = Number(process.env.PORT) || 5002;
const AI_SERVICE_URL = (process.env.AI_SERVICE_URL || 'http://localhost:5001').replace(/\/+$/, '');

const app = express();
app.use(cors());
app.use(jsonBodyParser);     // 100kb limit (1mb for PATCH /api/me profile photos)
app.use(bodyErrorHandler);   // 413 / 400 JSON errors for oversized or malformed bodies
app.use(sanitizeBody);       // strip $-operator and dotted keys (NoSQL injection)

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/serenemind';


// ==========================================
// 🔥 GAMIFICATION ENGINE
// ==========================================
const addPoints = async (userId, amount) => {
  const user = await User.findById(userId);
  if (!user) return null;
  user.points = (user.points || 0) + amount;
  await user.save();
  return user;
};

const collectUserStats = async (userId) => {
  const user = await User.findById(userId);
  const chats = await Chat.find({ userId, sender: 'user' });
  const botChats = await Chat.find({ userId, sender: 'bot' });
  const journals = await Journal.find({ userId });

  const uniqueEmotions = new Set();
  botChats.forEach((c) => {
    if (c.emotions?.length) uniqueEmotions.add(normalizeEmotion(c.emotions[0].label));
  });
  journals.forEach((j) => {
    if (j.emotions?.length) uniqueEmotions.add(normalizeEmotion(j.emotions[0].label));
  });

  return {
    user,
    chatMessages: chats.length,
    journalCount: journals.length,
    uniqueEmotions: uniqueEmotions.size,
    streak: user?.streakCount || 0,
    selfCare: user?.selfCareCompletions || 0,
    points: user?.points || 0,
  };
};

const syncAchievements = async (userId) => {
  const stats = await collectUserStats(userId);
  if (!stats.user) return [];

  const achievements = buildAchievements(stats, stats.user.unlockedAchievements || []);
  let newlyUnlocked = [];
  let bonusPoints = 0;

  for (const a of achievements) {
    if (a.earned && !(stats.user.unlockedAchievements || []).includes(a.id)) {
      newlyUnlocked.push(a.id);
      bonusPoints += a.points;
    }
  }

  if (newlyUnlocked.length) {
    stats.user.unlockedAchievements = [
      ...new Set([...(stats.user.unlockedAchievements || []), ...newlyUnlocked]),
    ];
    stats.user.points = (stats.user.points || 0) + bonusPoints;
    await stats.user.save();
  }

  return buildAchievements(
    { ...stats, points: stats.user.points },
    stats.user.unlockedAchievements || []
  );
};

// Last 7 days of mood, from 2 queries (bot chats in the window + journals for those dates),
// grouped per day in JS. Day windows are computed exactly as before: [new Date(dateStr),
// +1 day), where dateStr is the local date and new Date('YYYY-MM-DD') is UTC midnight.
const buildMoodWeek = async (userId) => {
  const windows = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = d.toLocaleDateString('en-CA');
    const startOfDay = new Date(dateStr);
    const endOfDay = new Date(dateStr);
    endOfDay.setDate(endOfDay.getDate() + 1);
    windows.push({ dateStr, startOfDay, endOfDay });
  }

  const [weekChats, weekJournals] = await Promise.all([
    // Oldest first, so ties in dominantFromList are broken the same way on every query plan.
    Chat.find(
      {
        userId,
        sender: 'bot',
        createdAt: { $gte: windows[0].startOfDay, $lt: windows[windows.length - 1].endOfDay },
      },
      'emotions createdAt'
    ).sort({ createdAt: 1 }).lean(),
    Journal.find({ userId, dateString: { $in: windows.map((w) => w.dateStr) } }, 'dateString emotions').lean(),
  ]);
  const journalByDate = new Map(weekJournals.map((j) => [j.dateString, j]));

  return windows.map(({ dateStr, startOfDay, endOfDay }) => {
    const dayChats = weekChats.filter((c) => c.createdAt >= startOfDay && c.createdAt < endOfDay);
    const dayJournal = journalByDate.get(dateStr);

    const dailyEmotions = [];
    dayChats.forEach((chat) => {
      if (chat.emotions?.length) dailyEmotions.push(chat.emotions[0].label);
    });
    if (dayJournal?.emotions?.length) {
      dailyEmotions.push(dayJournal.emotions[0].label);
    }

    const dominantEmotion = dailyEmotions.length
      ? dominantFromList(dailyEmotions)
      : 'NEUTRAL';
    const score = dailyEmotions.length
      ? Math.round(
          (dailyEmotions.reduce((s, e) => s + scoreEmotion(e), 0) / dailyEmotions.length) * 10
        ) / 10
      : null;
    const band = score != null ? bandForScore(score) : { label: 'No data', tone: 'empty' };

    return {
      date: dateStr,
      weekday: new Date(dateStr).toLocaleDateString(undefined, { weekday: 'short' }),
      dominantEmotion,
      emotionLabel: dailyEmotions.length ? displayEmotion(dominantEmotion) : 'No check-in',
      score,
      band: band.label,
      tone: band.tone,
      interactions: dailyEmotions.length,
      journaled: Boolean(dayJournal),
    };
  });
};

const updateStreak = async (userId) => {
  try {
    const user = await User.findById(userId);
    if (!user) return;

    const today = new Date().toLocaleDateString('en-CA');
    const yesterdayDate = new Date();
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterday = yesterdayDate.toLocaleDateString('en-CA');

    if (user.lastActiveDate === today) return user.streakCount;

    if (user.lastActiveDate === yesterday) {
      user.streakCount += 1;
      user.points = (user.points || 0) + 5;
    } else {
      user.streakCount = 1;
      user.points = (user.points || 0) + 2;
    }

    user.lastActiveDate = today;
    await user.save();
    await syncAchievements(userId);
    return user.streakCount;
  } catch (error) {
    console.error('Streak Engine Error:', error);
  }
};

// Middleware to extract userId from token
// The user's id comes ONLY from the verified token. Routes must never read a user id
// from req.body, req.query or req.params (see requireOwnUserId for URL ids).
const authMiddleware = (req, res, next) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: "No token provided" });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (!mongoose.Types.ObjectId.isValid(decoded.userId)) {
      return res.status(401).json({ error: "Invalid token" });
    }
    req.userId = String(decoded.userId);
    next();
  } catch (error) {
    res.status(401).json({ error: "Invalid token" });
  }
};

// For routes with :userId in the URL: it must be the token's own id, otherwise 403.
const requireOwnUserId = (req, res, next) => {
  if (req.params.userId !== req.userId) {
    return res.status(403).json({ error: "You can only access your own data" });
  }
  next();
};


// ==========================================
// 🔐 AUTHENTICATION ROUTES
// ==========================================

app.post('/api/register', registerLimiter, async (req, res) => {
  try {
    const invalid = checkStrings(req.body, ['name', 'email', 'password']);
    if (invalid) return res.status(400).json({ error: invalid });
    // Email format and password length (register only): { field, error } so the form can show it inline.
    const rejected = validateRegistration(req.body);
    if (rejected) return res.status(400).json(rejected);

    const { name, email, password } = req.body;
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ error: "User already exists with this email" });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = new User({ name, email, password: hashedPassword });
    await newUser.save();
    res.status(201).json({ message: "Account created successfully!" });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Server error during registration" });
  }
});

// Identical response for unknown email, wrong password and malformed input, so the API
// doesn't reveal which emails have accounts. 400 (not 401): the frontend treats any 401 as
// an expired session and redirects to /signin.
const INVALID_CREDENTIALS = { status: 400, body: { error: "Invalid credentials" } };
// Compared against when the email is unknown, so both cases take the same bcrypt time.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('not-a-real-password', 10);

app.post('/api/login', loginLimiter, async (req, res) => {
  const reject = () => res.status(INVALID_CREDENTIALS.status).json(INVALID_CREDENTIALS.body);
  try {
    if (checkStrings(req.body, ['email', 'password'])) return reject();

    const { email, password } = req.body;
    const user = await User.findOne({ email });

    const isMatch = await bcrypt.compare(password, user ? user.password : DUMMY_PASSWORD_HASH);
    if (!user || !isMatch) return reject();

    const token = jwt.sign({ userId: user._id }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

    res.json({
      message: "Login successful!",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        avatar: user.avatar || '',
        bio: user.bio || '',
        streakCount: user.streakCount || 0,
        points: user.points || 0,
      }
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Server error during login" });
  }
});


// ==========================================
// 💬 CHAT ORCHESTRATION ROUTES
// ==========================================

const CHAT_MEMORY_MESSAGES = 6; // the last 6 messages are sent to Llama 3
const CHAT_ROLES = new Set(['user', 'assistant']);

app.post('/api/chat', authMiddleware, async (req, res) => {
  try {
    const invalid = checkStrings(req.body, ['text'])
      || checkStrings(req.body, ['sessionId'], { required: false });
    if (invalid) return res.status(400).json({ error: invalid });

    const { text, sessionId } = req.body;
    // Only well-formed user/assistant turns are forwarded (no client-supplied "system" messages).
    const history = (Array.isArray(req.body.history) ? req.body.history : [])
      .filter((m) => m && CHAT_ROLES.has(m.role) && typeof m.content === 'string')
      .map((m) => ({ role: m.role, content: m.content }))
      .slice(-CHAT_MEMORY_MESSAGES);
    const userId = req.userId;
    const activeSession = sessionId || Date.now().toString();

    // 1. Save User Message to DB
    const userMsg = new Chat({ userId, sessionId: activeSession, sender: 'user', text, emotions: [] });
    await userMsg.save();

    // 2. Forward to Flask AI Server
    // Fallback if Flask is unreachable. NEED_HELP_HINT text matches backend/safety_config.py.
    let botResponseText = "I'm having trouble connecting to my thoughts right now. If you're struggling right now, tap Need help now.";
    let crisis = false; // decided only by Flask (backend/safety_config.py)
    let emotions = [];
    // Display-only: passed to the frontend, never stored or used in mood calculations.
    let secondaryEmotions = [];
    
    try {
      const flaskRes = await axios.post(`${AI_SERVICE_URL}/chat`, {
        text,
        history
      });
      botResponseText = flaskRes.data.bot_response;
      crisis = Boolean(flaskRes.data.crisis);
      emotions = flaskRes.data.emotions || [];
      secondaryEmotions = flaskRes.data.secondary_emotions || [];
    } catch (flaskErr) {
      console.error("Flask AI connection error:", flaskErr.message);
    }

    // 3. Save Bot Message to DB
    const botMsg = new Chat({ userId, sessionId: activeSession, sender: 'bot', text: botResponseText, emotions, crisis });
    await botMsg.save();

    // 4. Update Gamification
    await updateStreak(userId);
    await addPoints(userId, 3);
    await syncAchievements(userId);

    // 5. Return to Frontend
    res.status(200).json({
      bot_response: botResponseText,
      crisis,
      emotions: emotions,
      secondary_emotions: secondaryEmotions,
      sessionId: activeSession,
    });
  } catch (error) {
    console.error("Error in chat orchestration:", error);
    res.status(500).json({ error: "Failed to process message" });
  }
});

app.get('/api/chats', authMiddleware, async (req, res) => {
  try {
    const invalid = checkStrings(req.query, ['sessionId'], { required: false });
    if (invalid) return res.status(400).json({ error: invalid });

    const { sessionId } = req.query;
    const filter = { userId: req.userId };
    if (sessionId) filter.sessionId = sessionId;
    
    const history = await Chat.find(filter).sort({ createdAt: 1 });
    res.json(history);
  } catch (error) {
    console.error("Error fetching history:", error);
    res.status(500).json({ error: "Failed to fetch chat history" });
  }
});

app.get('/api/chats/sessions', authMiddleware, async (req, res) => {
  try {
    // Aggregate to get unique sessionIds, their first message, and the most recent timestamp
    const sessions = await Chat.aggregate([
      { $match: { userId: new mongoose.Types.ObjectId(req.userId) } },
      { $sort: { createdAt: 1 } },
      { $group: {
          _id: "$sessionId",
          title: { $first: "$text" }, // Use the very first message as the title
          createdAt: { $last: "$createdAt" } // Use the most recent activity for sorting
      }},
      { $sort: { createdAt: -1 } }
    ]);
    
    res.json(sessions);
  } catch (error) {
    console.error("Error fetching sessions:", error);
    res.status(500).json({ error: "Failed to fetch chat sessions" });
  }
});

app.delete('/api/chats/sessions/:sessionId', authMiddleware, async (req, res) => {
  try {
    const { sessionId } = req.params;
    await Chat.deleteMany({ userId: req.userId, sessionId: sessionId });
    res.json({ message: "Session deleted successfully" });
  } catch (error) {
    console.error("Error deleting session:", error);
    res.status(500).json({ error: "Failed to delete session" });
  }
});


// ==========================================
// 📓 DIGITAL DIARY ORCHESTRATION ROUTES
// ==========================================

const DATE_STRING = /^\d{4}-\d{2}-\d{2}$/;

app.post('/api/journals', authMiddleware, async (req, res) => {
  try {
    const invalid = checkStrings(req.body, ['text'])
      || checkStrings(req.body, ['dateString'], { required: false });
    if (invalid) return res.status(400).json({ error: invalid });
    if (req.body.dateString !== undefined && !DATE_STRING.test(req.body.dateString)) {
      return res.status(400).json({ error: 'dateString must be YYYY-MM-DD' });
    }

    const { text, dateString } = req.body;
    const userId = req.userId;
    const activeDate = dateString || new Date().toLocaleDateString('en-CA');

    // Fetch AI Insight from Flask
    // Fallback if Flask is unreachable. NEED_HELP_HINT text matches backend/safety_config.py.
    let aiSummary = "Your thoughts are safe here. If you're struggling right now, tap Need help now.";
    let reflectionPrompt = "";
    let crisis = false;
    let emotions = [];
    // Display-only: passed to the frontend, never stored or used in mood calculations.
    let secondaryEmotions = [];
    
    try {
      const flaskRes = await axios.post(`${AI_SERVICE_URL}/journal_insight`, { text });
      aiSummary = flaskRes.data.summary;
      reflectionPrompt = flaskRes.data.reflection_prompt || "";
      crisis = Boolean(flaskRes.data.crisis);
      emotions = flaskRes.data.emotions || [];
      secondaryEmotions = flaskRes.data.secondary_emotions || [];
    } catch (flaskErr) {
      console.error("Flask AI connection error for journals:", flaskErr.message);
    }

    // Save to DB
    let journal = await Journal.findOne({ userId, dateString: activeDate });
    if (journal) {
      journal.content = text;
      journal.aiSummary = aiSummary;
      journal.reflectionPrompt = reflectionPrompt;
      journal.crisis = crisis;
      journal.emotions = emotions;
      await journal.save();
    } else {
      journal = new Journal({ userId, dateString: activeDate, content: text, aiSummary, reflectionPrompt, crisis, emotions });
      await journal.save();
    }
    
    await updateStreak(userId);
    await addPoints(userId, 8);
    await syncAchievements(userId);

    res.json({
      success: true,
      journal: journal,
      aiReflection: aiSummary,
      reflection_prompt: reflectionPrompt,
      crisis,
      secondary_emotions: secondaryEmotions
    });
  } catch (error) {
    console.error("Error saving journal:", error);
    res.status(500).json({ error: "Failed to save journal entry" });
  }
});

app.get('/api/journals', authMiddleware, async (req, res) => {
  try {
    const journals = await Journal.find({ userId: req.userId }).sort({ dateString: -1 });
    res.json(journals);
  } catch (error) {
    console.error("Error fetching journals:", error);
    res.status(500).json({ error: "Failed to fetch journals" });
  }
});


// ==========================================
// 📊 DASHBOARD + WELLNESS (REAL DATA)
// ==========================================
app.get('/api/dashboard', authMiddleware, async (req, res) => {
  try {
    const userId = req.userId;
    const stats = await collectUserStats(userId);
    const days = await buildMoodWeek(userId);
    const achievements = await syncAchievements(userId);
    const insight = insightForTrend(days);
    const today = days[days.length - 1];
    const selfCare = selfCareForEmotion(
      today.interactions > 0 ? today.dominantEmotion : 'NEUTRAL'
    );

    const recentJournals = (await Journal.find({ userId }).sort({ dateString: -1 }).limit(4)).map(
      (j) => ({
        id: j._id,
        date: j.dateString,
        preview: (j.content || '').slice(0, 120) + ((j.content || '').length > 120 ? '…' : ''),
        mood: j.emotions?.length ? displayEmotion(j.emotions[0].label) : 'Reflective',
        summary: j.aiSummary || null,
      })
    );

    const chartData = {
      labels: days.map((d) => d.weekday),
      scores: days.map((d) => (d.score == null ? null : d.score)),
      emotions: days.map((d) => d.emotionLabel),
      bands: days.map((d) => d.band),
      interactions: days.map((d) => d.interactions),
      hasData: days.map((d) => d.interactions > 0),
    };

    res.json({
      user: {
        name: stats.user?.name,
        streakCount: stats.streak,
        points: stats.user?.points || 0,
      },
      streak: streakMilestones(stats.streak),
      insight,
      today: {
        emotion: today.emotionLabel,
        band: today.band,
        tone: today.tone,
        interactions: today.interactions,
        journaled: today.journaled,
      },
      selfCare,
      days,
      chartData,
      recentJournals,
      achievements: achievements.slice(0, 6),
      stats: {
        chatMessages: stats.chatMessages,
        journalCount: stats.journalCount,
        uniqueEmotions: stats.uniqueEmotions,
        selfCare: stats.selfCare,
      },
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    res.status(500).json({ error: 'Failed to load dashboard' });
  }
});

app.get('/api/wellness', authMiddleware, async (req, res) => {
  try {
    const userId = req.userId;
    const stats = await collectUserStats(userId);
    const days = await buildMoodWeek(userId);
    const achievements = await syncAchievements(userId);
    const insight = insightForTrend(days);

    res.json({
      streak: streakMilestones(stats.streak),
      points: stats.user?.points || 0,
      insight,
      days,
      chartData: {
        labels: days.map((d) => d.weekday),
        scores: days.map((d) => (d.score == null ? null : d.score)),
        emotions: days.map((d) => d.emotionLabel),
        bands: days.map((d) => d.band),
        interactions: days.map((d) => d.interactions),
        hasData: days.map((d) => d.interactions > 0),
      },
      badges: achievements,
      stats: {
        chatMessages: stats.chatMessages,
        journalCount: stats.journalCount,
        uniqueEmotions: stats.uniqueEmotions,
        selfCare: stats.selfCare,
        earnedCount: achievements.filter((a) => a.earned).length,
        totalCount: achievements.length,
      },
      selfCare: selfCareForEmotion(
        days[days.length - 1].interactions > 0
          ? days[days.length - 1].dominantEmotion
          : 'NEUTRAL'
      ),
    });
  } catch (error) {
    console.error('Wellness error:', error);
    res.status(500).json({ error: 'Failed to load wellness data' });
  }
});

app.post('/api/self-care/complete', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    user.selfCareCompletions = (user.selfCareCompletions || 0) + 1;
    user.points = (user.points || 0) + 15;
    await user.save();

    await updateStreak(req.userId);
    const achievements = await syncAchievements(req.userId);
    const fresh = await User.findById(req.userId);

    res.json({
      success: true,
      points: fresh.points,
      selfCareCompletions: fresh.selfCareCompletions,
      streakCount: fresh.streakCount,
      achievements,
      message: 'Self-care practice logged. Well done.',
    });
  } catch (error) {
    console.error('Self-care complete error:', error);
    res.status(500).json({ error: 'Failed to log self-care' });
  }
});

app.get('/api/me', authMiddleware, async (req, res) => {
  try {
    const stats = await collectUserStats(req.userId);
    res.json({
      id: stats.user._id,
      name: stats.user.name,
      email: stats.user.email,
      avatar: stats.user.avatar || '',
      bio: stats.user.bio || '',
      streakCount: stats.streak,
      points: stats.user.points || 0,
      selfCareCompletions: stats.selfCare,
      journalCount: stats.journalCount,
      chatMessages: stats.chatMessages,
      createdAt: stats.user.createdAt,
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to load profile' });
  }
});

app.patch('/api/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const { name, bio, avatar, removeAvatar } = req.body;

    if (typeof name === 'string') {
      const trimmed = name.trim();
      if (trimmed.length < 2) {
        return res.status(400).json({ error: 'Alias must be at least 2 characters' });
      }
      if (trimmed.length > 40) {
        return res.status(400).json({ error: 'Alias must be under 40 characters' });
      }
      user.name = trimmed;
    }

    if (typeof bio === 'string') {
      if (bio.length > 280) {
        return res.status(400).json({ error: 'Bio must be under 280 characters' });
      }
      user.bio = bio.trim();
    }

    if (removeAvatar === true) {
      user.avatar = '';
    } else if (typeof avatar === 'string') {
      if (avatar && !avatar.startsWith('data:image/')) {
        return res.status(400).json({ error: 'Avatar must be an image upload' });
      }
      // ~900KB base64 cap to keep Mongo docs reasonable
      if (avatar && avatar.length > 900000) {
        return res.status(400).json({ error: 'Image is too large. Try a smaller photo.' });
      }
      user.avatar = avatar || '';
    }

    await user.save();

    res.json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        avatar: user.avatar || '',
        bio: user.bio || '',
        streakCount: user.streakCount || 0,
        points: user.points || 0,
      },
      message: 'Profile updated',
    });
  } catch (error) {
    console.error('Profile update error:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

app.get('/api/users/:userId/mood-trends', authMiddleware, requireOwnUserId, async (req, res) => {
  try {
    const days = await buildMoodWeek(req.userId);
    res.json(days);
  } catch (error) {
    console.error('Error generating mood trends:', error);
    res.status(500).json({ error: 'Failed to load trends' });
  }
});

// Connect and listen only when started directly (npm start / node server.js). The Jest tests
// import the app instead and connect it to an in-memory MongoDB.
if (require.main === module) {
  mongoose.connect(MONGO_URI)
    .then(() => console.log('✅ MongoDB Connected Successfully!'))
    .catch((err) => console.error('❌ Database Connection Error:', err));

  app.listen(PORT, () => {
    console.log(`🚀 Unified API Gateway Server running on http://localhost:${PORT} (AI service: ${AI_SERVICE_URL})`);
  });
}

module.exports = app;
