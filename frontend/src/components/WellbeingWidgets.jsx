import React, { useState } from 'react';
import { Wind, Heart, Leaf, CheckCircle2, Sparkles } from 'lucide-react';
import './WellbeingWidgets.css';

export const SelfCarePanel = ({ card, onComplete, completing }) => {
  const [done, setDone] = useState(false);
  if (!card) return null;

  const Icon =
    card.type === 'breathing' ? Wind : card.type === 'warmth' ? Heart : Leaf;

  const handleComplete = async () => {
    if (done || completing) return;
    await onComplete?.();
    setDone(true);
  };

  return (
    <article className={`selfcare-panel type-${card.type || 'ground'}`}>
      <header className="selfcare-panel-head">
        <span className="selfcare-panel-icon">
          <Icon size={18} strokeWidth={1.75} />
        </span>
        <div>
          <p className="selfcare-kicker">Self-care · {card.duration || '2 min'}</p>
          <h3>{card.title}</h3>
        </div>
      </header>

      <p className="selfcare-matched">
        Matched to today&apos;s tone: <strong>{card.emotion}</strong>
      </p>
      <p className="selfcare-message">{card.message}</p>

      {card.type === 'breathing' && (
        <div className="selfcare-breath" aria-hidden="true">
          <div className="selfcare-breath-circle">
            <Wind size={24} />
          </div>
          <span>In · Hold · Out</span>
        </div>
      )}

      <ol className="selfcare-steps">
        {(card.steps || []).map((step, i) => (
          <li key={i}>{step}</li>
        ))}
      </ol>

      <button
        type="button"
        className={`selfcare-complete ${done ? 'is-done' : ''}`}
        onClick={handleComplete}
        disabled={done || completing}
      >
        {done ? (
          <>
            <CheckCircle2 size={16} /> Practice completed · +15 pts
          </>
        ) : completing ? (
          <span className="spinner small" />
        ) : (
          <>
            <Sparkles size={16} /> Mark practice complete
          </>
        )}
      </button>
    </article>
  );
};

export const StreakQuest = ({ streak }) => {
  if (!streak) return null;
  const { current, marks, nextTarget, progressToNext, label } = streak;

  return (
    <article className="streak-quest soft-panel">
      <div className="streak-quest-top">
        <div>
          <p className="streak-kicker">Care streak</p>
          <h3>
            {current} day{current === 1 ? '' : 's'}
          </h3>
        </div>
        <div className="streak-ring" style={{ '--p': `${progressToNext}%` }}>
          <span>{nextTarget ? `${current}/${nextTarget}` : '★'}</span>
        </div>
      </div>

      <p className="streak-label">{label}</p>

      <div className="streak-track" role="list" aria-label="Streak milestones">
        {marks.map((m) => {
          const reached = current >= m;
          const isNext = m === nextTarget;
          return (
            <div
              key={m}
              className={`streak-milestone ${reached ? 'reached' : ''} ${isNext ? 'next' : ''}`}
              role="listitem"
            >
              <span className="streak-dot" />
              <span className="streak-day">{m}d</span>
            </div>
          );
        })}
      </div>

      <div className="streak-bar">
        <div className="streak-bar-fill" style={{ width: `${progressToNext}%` }} />
      </div>
    </article>
  );
};

const ICONS = {
  Flame: '🔥',
  Book: '📔',
  Heart: '♡',
  Shield: '◈',
  Zap: '⚡',
  Leaf: '🌿',
  Wind: '◎',
  Message: '💬',
  Pen: '✎',
};

export const AchievementGrid = ({ achievements = [], compact = false }) => {
  if (!achievements.length) {
    return <p className="achievements-empty">Start chatting or journaling to unlock achievements.</p>;
  }

  return (
    <div className={`achievement-grid ${compact ? 'compact' : ''}`}>
      {achievements.map((a) => (
        <article
          key={a.id}
          className={`achievement-card soft-panel ${a.earned ? 'earned' : 'locked'}`}
        >
          <div className="achievement-top">
            <span className="achievement-icon" aria-hidden="true">
              {ICONS[a.icon] || '★'}
            </span>
            <span className="achievement-points">+{a.points}</span>
          </div>
          <h4>{a.name}</h4>
          <p>{a.description}</p>
          <div className="achievement-progress">
            <div className="achievement-progress-track">
              <div
                className="achievement-progress-fill"
                style={{ width: `${a.progress}%` }}
              />
            </div>
            <span className="achievement-count">
              {a.earned ? 'Unlocked' : `${a.current}/${a.target}`}
            </span>
          </div>
        </article>
      ))}
    </div>
  );
};
