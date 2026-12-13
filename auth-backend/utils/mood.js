/**
 * Shared mood + gamification helpers for SereneMind API
 */

const EMOTION_SCORE = {
  JOY: 9,
  AMUSEMENT: 8,
  EXCITEMENT: 8,
  GRATITUDE: 9,
  LOVE: 9,
  CARING: 8,
  OPTIMISM: 8,
  RELIEF: 7,
  PRIDE: 7,
  APPROVAL: 7,
  ADMIRATION: 7,
  DESIRE: 6,
  CURIOSITY: 6,
  SURPRISE: 6,
  REALIZATION: 5,
  NEUTRAL: 5,
  CONFUSION: 4,
  EMBARRASSMENT: 3,
  NERVOUSNESS: 3,
  ANXIETY: 3,
  FEAR: 2,
  DISAPPROVAL: 3,
  ANNOYANCE: 3,
  ANGER: 2,
  DISGUST: 2,
  DISAPPOINTMENT: 2,
  SADNESS: 2,
  GRIEF: 1,
  REMORSE: 2,
  LONELINESS: 2,
};

const MOOD_BANDS = [
  { min: 7.5, label: 'Lifted', tone: 'positive' },
  { min: 5.5, label: 'Balanced', tone: 'neutral' },
  { min: 3.5, label: 'Uneasy', tone: 'caution' },
  { min: 0, label: 'Heavy', tone: 'low' },
];

function normalizeEmotion(label) {
  if (!label) return 'NEUTRAL';
  return String(label).trim().toUpperCase().replace(/\s+/g, '_');
}

function scoreEmotion(label) {
  const key = normalizeEmotion(label);
  return EMOTION_SCORE[key] ?? 5;
}

function bandForScore(score) {
  return MOOD_BANDS.find((b) => score >= b.min) || MOOD_BANDS[MOOD_BANDS.length - 1];
}

function displayEmotion(label) {
  const key = normalizeEmotion(label);
  return key
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function dominantFromList(emotions) {
  if (!emotions.length) return 'NEUTRAL';
  const counts = {};
  let best = emotions[0];
  let max = 0;
  emotions.forEach((e) => {
    const key = normalizeEmotion(e);
    counts[key] = (counts[key] || 0) + 1;
    if (counts[key] > max) {
      max = counts[key];
      best = key;
    }
  });
  return best;
}

function selfCareForEmotion(emotion) {
  const key = normalizeEmotion(emotion);

  if (['ANXIETY', 'NERVOUSNESS', 'FEAR', 'EMBARRASSMENT'].includes(key)) {
    return {
      type: 'breathing',
      title: 'Breathing reset',
      emotion: displayEmotion(key),
      message: 'Anxiety often lives in the body. Slow the breath to signal safety.',
      steps: [
        'Sit comfortably and soften your shoulders',
        'Inhale through the nose for 4 counts',
        'Hold gently for 2 counts',
        'Exhale through the mouth for 6 counts',
        'Repeat for 1–2 minutes',
      ],
      duration: '2 min',
    };
  }

  if (['SADNESS', 'GRIEF', 'DISAPPOINTMENT', 'REMORSE', 'LONELINESS'].includes(key)) {
    return {
      type: 'comfort',
      title: 'Gentle grounding',
      emotion: displayEmotion(key),
      message: 'Heavy feelings deserve room — not a quick fix.',
      steps: [
        'Name the feeling in one word',
        'Place a hand on your chest for 30 seconds',
        'Drink a glass of water',
        'Write one honest sentence in your journal',
      ],
      duration: '3 min',
    };
  }

  if (['ANGER', 'ANNOYANCE', 'DISGUST', 'DISAPPROVAL'].includes(key)) {
    return {
      type: 'release',
      title: 'Release the charge',
      emotion: displayEmotion(key),
      message: 'Anger is information. Let the intensity move without acting on it.',
      steps: [
        'Unclench your jaw and hands',
        'Take 5 firm exhales',
        'Step away for a short walk if you can',
        'Return when your body feels 10% calmer',
      ],
      duration: '3 min',
    };
  }

  if (['JOY', 'GRATITUDE', 'RELIEF', 'OPTIMISM', 'LOVE', 'CARING', 'PRIDE', 'AMUSEMENT'].includes(key)) {
    return {
      type: 'warmth',
      title: 'Savor this moment',
      emotion: displayEmotion(key),
      message: 'Positive states grow when we notice them on purpose.',
      steps: [
        'Pause and name what feels good',
        'Hold the feeling for three slow breaths',
        'Optionally note it in your journal',
      ],
      duration: '1 min',
    };
  }

  return {
    type: 'ground',
    title: 'Present-moment check-in',
    emotion: displayEmotion(key),
    message: 'A short reset helps you return to yourself.',
    steps: [
      'Feel both feet on the floor',
      'Name 3 colors you can see',
      'Take one slow breath in and out',
    ],
    duration: '1 min',
  };
}

function insightForTrend(days) {
  const active = days.filter((d) => d.interactions > 0);
  if (!active.length) {
    return {
      headline: 'Your mood map is waiting',
      detail: 'Chat or journal a little this week — trends become clearer with a few check-ins.',
    };
  }

  const avg =
    active.reduce((sum, d) => sum + d.score, 0) / active.length;
  const band = bandForScore(avg);
  const dominant = dominantFromList(active.map((d) => d.dominantEmotion));
  const lowDays = active.filter((d) => d.score <= 3).length;

  if (band.tone === 'positive') {
    return {
      headline: `This week feels mostly ${band.label.toLowerCase()}`,
      detail: `Your most common emotional tone was ${displayEmotion(dominant)}. Keep the habits that are supporting you.`,
    };
  }

  if (lowDays >= 3) {
    return {
      headline: 'Several heavier days showed up',
      detail: `${displayEmotion(dominant)} appeared often. Consider a self-care practice below, or Find Help if you need a human.`,
    };
  }

  if (band.tone === 'caution') {
    return {
      headline: 'Unease has been present',
      detail: `Dominant tone: ${displayEmotion(dominant)}. Small grounding steps can help — try the self-care card.`,
    };
  }

  return {
    headline: `Overall mood: ${band.label}`,
    detail: `Most frequent emotion: ${displayEmotion(dominant)} across ${active.length} active day${active.length === 1 ? '' : 's'}.`,
  };
}

const ACHIEVEMENT_DEFS = [
  {
    id: 'first_chat',
    name: 'First Conversation',
    description: 'Send your first message to SereneMind',
    icon: 'Message',
    target: 1,
    metric: 'chatMessages',
    points: 20,
  },
  {
    id: 'first_journal',
    name: 'First Reflection',
    description: 'Write your first journal entry',
    icon: 'Book',
    target: 1,
    metric: 'journalCount',
    points: 25,
  },
  {
    id: 'emotion_explorer',
    name: 'Emotion Explorer',
    description: 'Log 5 different emotions',
    icon: 'Heart',
    target: 5,
    metric: 'uniqueEmotions',
    points: 40,
  },
  {
    id: 'streak_3',
    name: 'Getting Started',
    description: 'Reach a 3-day care streak',
    icon: 'Leaf',
    target: 3,
    metric: 'streak',
    points: 30,
  },
  {
    id: 'streak_7',
    name: 'Week of Care',
    description: 'Maintain a 7-day streak',
    icon: 'Flame',
    target: 7,
    metric: 'streak',
    points: 70,
  },
  {
    id: 'streak_30',
    name: 'Steady Month',
    description: 'Maintain a 30-day streak',
    icon: 'Zap',
    target: 30,
    metric: 'streak',
    points: 200,
  },
  {
    id: 'self_care_3',
    name: 'Self-Care Practice',
    description: 'Complete 3 self-care exercises',
    icon: 'Wind',
    target: 3,
    metric: 'selfCare',
    points: 45,
  },
  {
    id: 'journal_5',
    name: 'Reflective Writer',
    description: 'Write 5 journal entries',
    icon: 'Pen',
    target: 5,
    metric: 'journalCount',
    points: 60,
  },
  {
    id: 'chat_20',
    name: 'Trusted Companion',
    description: 'Exchange 20 messages',
    icon: 'Shield',
    target: 20,
    metric: 'chatMessages',
    points: 50,
  },
];

function buildAchievements(stats, unlockedIds = []) {
  return ACHIEVEMENT_DEFS.map((def) => {
    const current = Math.min(stats[def.metric] || 0, def.target);
    const earned = current >= def.target || unlockedIds.includes(def.id);
    const progress = Math.round((current / def.target) * 100);
    return {
      id: def.id,
      name: def.name,
      description: def.description,
      icon: def.icon,
      target: def.target,
      current: earned ? def.target : current,
      progress: earned ? 100 : progress,
      earned,
      points: def.points,
    };
  });
}

function streakMilestones(streak) {
  const marks = [3, 7, 14, 30];
  const next = marks.find((m) => streak < m) || null;
  return {
    current: streak,
    marks,
    nextTarget: next,
    progressToNext: next ? Math.min(100, Math.round((streak / next) * 100)) : 100,
    label: next ? `${streak} / ${next} days to next milestone` : `${streak}-day streak — legend status`,
  };
}

module.exports = {
  EMOTION_SCORE,
  normalizeEmotion,
  scoreEmotion,
  bandForScore,
  displayEmotion,
  dominantFromList,
  selfCareForEmotion,
  insightForTrend,
  ACHIEVEMENT_DEFS,
  buildAchievements,
  streakMilestones,
};
