/**
 * Mood-aware wellness plans for the Wellness dashboard.
 */

const PLAN_BY_TONE = {
  low: {
    focus: 'Gentle recovery',
    summary:
      'Your recent trend leans heavy. Prioritize rest, soft movement, and connection — nothing forceful.',
    exercises: [
      {
        title: 'Slow walk (10–15 min)',
        why: 'Light movement can ease low mood without overwhelming your system.',
        how: 'Walk outdoors if possible. No pace goals — just notice your feet and breath.',
        duration: '15 min',
        intensity: 'Easy',
      },
      {
        title: 'Stretch & release',
        why: 'Grief and sadness often sit in the shoulders and chest.',
        how: 'Neck rolls, shoulder opens, and a forward fold for 5 breaths each.',
        duration: '8 min',
        intensity: 'Easy',
      },
      {
        title: 'Box breathing',
        why: 'Stabilizes the nervous system when energy is flat or heavy.',
        how: 'Inhale 4 · hold 4 · exhale 4 · hold 4. Repeat 6 rounds.',
        duration: '5 min',
        intensity: 'Restorative',
      },
    ],
    habits: [
      { title: 'Drink water early', detail: 'Start with one full glass within an hour of waking.' },
      { title: 'One kind check-in', detail: 'Message someone you trust — even a short “thinking of you.”' },
      { title: 'Earlier wind-down', detail: 'Dim screens 30 minutes before sleep if you can.' },
    ],
    avoid: 'Skipping meals, isolating all day, or forcing high-intensity workouts.',
  },
  caution: {
    focus: 'Calm the charge',
    summary:
      'Unease has been present. Grounding movement and breath work help settle the body first.',
    exercises: [
      {
        title: 'Grounding walk',
        why: 'Anxiety softens when attention returns to the body and surroundings.',
        how: 'Walk and name 5 things you see, 4 you feel, 3 you hear.',
        duration: '12 min',
        intensity: 'Easy',
      },
      {
        title: 'Physiological sigh',
        why: 'A fast, evidence-backed way to lower stress arousal.',
        how: 'Double inhale through the nose, long exhale through the mouth. Repeat 5 times.',
        duration: '3 min',
        intensity: 'Restorative',
      },
      {
        title: 'Wall push + shake',
        why: 'Releases restless energy stored in muscles.',
        how: 'Push into a wall for 10 seconds, then gently shake arms and legs for 20 seconds.',
        duration: '5 min',
        intensity: 'Moderate',
      },
    ],
    habits: [
      { title: 'Caffeine curb', detail: 'Pause extra tea/coffee after mid-afternoon if you feel wired.' },
      { title: 'Jaw & shoulder scan', detail: 'Unclench every hour — set a soft reminder.' },
      { title: 'Short outdoor air', detail: 'Two minutes of sky and fresh air between tasks.' },
    ],
    avoid: 'Back-to-back stressful news scrolling and skipping lunch.',
  },
  neutral: {
    focus: 'Steady balance',
    summary:
      'You are in a balanced band. Keep light structure — movement, hydration, and one reflective habit.',
    exercises: [
      {
        title: 'Brisk walk or light jog',
        why: 'Maintains mood stability and energy across the week.',
        how: 'Comfortable pace where you can still talk. Focus on rhythm.',
        duration: '20 min',
        intensity: 'Moderate',
      },
      {
        title: 'Mobility flow',
        why: 'Keeps the body open so stress does not accumulate unnoticed.',
        how: 'Cat-cow, hip openers, side stretches — 45 seconds each side.',
        duration: '10 min',
        intensity: 'Easy',
      },
      {
        title: 'Mindful cool-down',
        why: 'Links body care with emotional awareness.',
        how: 'After movement, sit for 2 minutes and name one feeling without fixing it.',
        duration: '2 min',
        intensity: 'Restorative',
      },
    ],
    habits: [
      { title: 'Journal 5 lines', detail: 'Capture what felt steady and what felt off today.' },
      { title: 'Hydration rhythm', detail: 'Aim for water with each meal.' },
      { title: 'Consistent bedtime window', detail: 'Keep sleep within a 1-hour window tonight.' },
    ],
    avoid: 'All-or-nothing routines — small consistency beats intensity spikes.',
  },
  positive: {
    focus: 'Sustain the lift',
    summary:
      'Your trend looks lifted. Protect the good energy with joyful movement and gratitude habits.',
    exercises: [
      {
        title: 'Joyful cardio',
        why: 'Positive mood compounds when paired with enjoyable movement.',
        how: 'Dance, cycle, or a playful run — choose what feels fun, not punishing.',
        duration: '20–25 min',
        intensity: 'Moderate',
      },
      {
        title: 'Strength basics',
        why: 'Builds resilience so brighter weeks feel sturdy, not fragile.',
        how: 'Squats, wall push-ups, glute bridges — 2 easy rounds.',
        duration: '12 min',
        intensity: 'Moderate',
      },
      {
        title: 'Gratitude cool-down',
        why: 'Savoring extends positive emotional states.',
        how: 'After exercise, write or say 3 specific things that felt good today.',
        duration: '3 min',
        intensity: 'Restorative',
      },
    ],
    habits: [
      { title: 'Share the good', detail: 'Tell someone one win — connection amplifies uplift.' },
      { title: 'Protect sleep', detail: 'Don’t trade rest for over-scheduling while energy is high.' },
      { title: 'Creative outlet', detail: '10 minutes of music, drawing, or cooking for pleasure.' },
    ],
    avoid: 'Overcommitting just because you feel capable today.',
  },
  empty: {
    focus: 'Start gently',
    summary:
      'Not enough mood signals yet. Begin with a light check-in plan — chat, journal, and one easy exercise.',
    exercises: [
      {
        title: 'Reset walk',
        why: 'A simple baseline habit that supports any mood.',
        how: 'Walk for 10 minutes without your phone if you can.',
        duration: '10 min',
        intensity: 'Easy',
      },
      {
        title: 'Breathing arrival',
        why: 'Creates a calm starting point for the week.',
        how: 'Inhale for 4, exhale for 6 — eight rounds.',
        duration: '4 min',
        intensity: 'Restorative',
      },
    ],
    habits: [
      { title: 'One chat check-in', detail: 'Open Chat and share how today feels in one sentence.' },
      { title: 'One journal line', detail: 'Write a single honest line before bed.' },
      { title: 'Water + stretch', detail: 'Glass of water + 60-second stretch after waking.' },
    ],
    avoid: 'Waiting for the “perfect” mood to start caring for yourself.',
  },
};

export function buildWellnessPlan(days = [], today = {}) {
  const active = days.filter((d) => d.interactions > 0);
  let tone = today.tone || 'empty';

  if (active.length) {
    const scoreAvg =
      active.reduce((s, d) => s + (d.score ?? 5), 0) / active.length;
    if (scoreAvg >= 7.5) tone = 'positive';
    else if (scoreAvg >= 5.5) tone = 'neutral';
    else if (scoreAvg >= 3.5) tone = 'caution';
    else tone = 'low';
  } else if (!today.interactions) {
    tone = 'empty';
  }

  const plan = PLAN_BY_TONE[tone] || PLAN_BY_TONE.empty;

  const emotionCounts = {};
  active.forEach((d) => {
    const key = d.emotionLabel || 'Unknown';
    emotionCounts[key] = (emotionCounts[key] || 0) + 1;
  });
  const topEmotions = Object.entries(emotionCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, count]) => ({ name, count }));

  const activeDays = active.length;
  const journalDays = days.filter((d) => d.journaled).length;
  const trendDirection = (() => {
    if (active.length < 2) return 'Building';
    const first = active[0].score ?? 5;
    const last = active[active.length - 1].score ?? 5;
    if (last - first >= 1.2) return 'Improving';
    if (first - last >= 1.2) return 'Softening';
    return 'Steady';
  })();

  return {
    tone,
    ...plan,
    topEmotions,
    metrics: {
      activeDays,
      journalDays,
      trendDirection,
      avgScore:
        active.length > 0
          ? Math.round((active.reduce((s, d) => s + (d.score ?? 5), 0) / active.length) * 10) / 10
          : null,
    },
  };
}

/** Gamified points / level system */
export const POINT_TIERS = [
  { level: 1, name: 'Seedling', min: 0, color: '#B9D2B3' },
  { level: 2, name: 'Sprout', min: 50, color: '#6FB087' },
  { level: 3, name: 'Grove', min: 150, color: '#4F8A5C' },
  { level: 4, name: 'Canopy', min: 300, color: '#E7B98C' },
  { level: 5, name: 'Sanctuary', min: 500, color: '#D98E5F' },
  { level: 6, name: 'Luminous', min: 800, color: '#C9B8DD' },
];

export function getPointsProgress(points = 0) {
  const pts = Math.max(0, points || 0);
  let current = POINT_TIERS[0];
  let next = POINT_TIERS[1];

  for (let i = 0; i < POINT_TIERS.length; i++) {
    if (pts >= POINT_TIERS[i].min) {
      current = POINT_TIERS[i];
      next = POINT_TIERS[i + 1] || null;
    }
  }

  const floor = current.min;
  const ceiling = next ? next.min : floor + 100;
  const span = Math.max(1, ceiling - floor);
  const into = Math.min(span, pts - floor);
  const percent = next ? Math.round((into / span) * 100) : 100;

  return {
    points: pts,
    level: current.level,
    tierName: current.name,
    tierColor: current.color,
    nextTierName: next?.name || null,
    pointsToNext: next ? Math.max(0, next.min - pts) : 0,
    percent,
    floor,
    ceiling,
  };
}

export function estimatePointBreakdown(stats = {}) {
  const chats = stats.chatMessages || 0;
  const journals = stats.journalCount || 0;
  const selfCare = stats.selfCare || 0;
  const streak = stats.streak || 0;

  return [
    { label: 'Conversations', value: chats * 3, hint: `${chats} msgs × ~3 pts` },
    { label: 'Journal entries', value: journals * 8, hint: `${journals} entries × ~8 pts` },
    { label: 'Self-care practices', value: selfCare * 15, hint: `${selfCare} × 15 pts` },
    { label: 'Streak bonuses', value: streak * 5, hint: `${streak}-day streak support` },
  ];
}
