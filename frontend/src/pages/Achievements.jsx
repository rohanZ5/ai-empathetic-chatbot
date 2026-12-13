import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import {
  Trophy,
  Sparkles,
  Target,
  Flame,
  ArrowRight,
  Star,
  Shield,
  Zap,
} from 'lucide-react';
import api from '../api/axios';
import { StreakQuest, AchievementGrid } from '../components/WellbeingWidgets';
import {
  getPointsProgress,
  estimatePointBreakdown,
  POINT_TIERS,
} from '../utils/wellnessPlan';
import './Achievements.css';

const Achievements = () => {
  const { user, updateUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);

  useEffect(() => {
    const load = async () => {
      try {
        const response = await api.get('/wellness');
        setData(response.data);
        if (updateUser) {
          updateUser({
            points: response.data.points,
            streakCount: response.data.streak?.current,
          });
        }
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const pointsProgress = useMemo(
    () => getPointsProgress(data?.points ?? user?.points ?? 0),
    [data, user]
  );

  const breakdown = useMemo(
    () =>
      estimatePointBreakdown({
        chatMessages: data?.stats?.chatMessages,
        journalCount: data?.stats?.journalCount,
        selfCare: data?.stats?.selfCare,
        streak: data?.streak?.current,
      }),
    [data]
  );

  if (loading || !data) {
    return (
      <div className="page-loader">
        <div className="spinner" />
      </div>
    );
  }

  const earned = data.badges.filter((b) => b.earned);
  const locked = data.badges.filter((b) => !b.earned);
  const nextQuests = locked.slice(0, 3);

  return (
    <div className="achievements-page page-enter-active">
      <header className="ach-header">
        <div>
          <p className="ach-eyebrow">Achievements · Gamified progress</p>
          <h1>Your care quests</h1>
          <p>
            Earn points by chatting, journaling, keeping streaks, and completing
            self-care. Level up through wellness tiers.
          </p>
        </div>
        <Link to="/wellness" className="ach-wellness-link">
          Mood dashboard <ArrowRight size={14} />
        </Link>
      </header>

      {/* Points / Level hero */}
      <section className="points-hero soft-panel">
        <div className="points-hero-main">
          <div className="tier-badge" style={{ '--tier': pointsProgress.tierColor }}>
            <Trophy size={22} />
            <div>
              <span>Level {pointsProgress.level}</span>
              <strong>{pointsProgress.tierName}</strong>
            </div>
          </div>

          <div className="points-total">
            <Sparkles size={18} />
            <div>
              <span>Total points</span>
              <strong>{pointsProgress.points}</strong>
            </div>
          </div>
        </div>

        <div className="xp-block">
          <div className="xp-labels">
            <span>
              {pointsProgress.nextTierName
                ? `Progress to ${pointsProgress.nextTierName}`
                : 'Max tier reached'}
            </span>
            <span>
              {pointsProgress.nextTierName
                ? `${pointsProgress.pointsToNext} pts to go`
                : 'Legend'}
            </span>
          </div>
          <div className="xp-track">
            <div
              className="xp-fill"
              style={{
                width: `${pointsProgress.percent}%`,
                background: `linear-gradient(90deg, ${pointsProgress.tierColor}, #6FB087)`,
              }}
            />
          </div>
          <div className="xp-range">
            <span>{pointsProgress.floor} pts</span>
            <span>{pointsProgress.percent}%</span>
            <span>{pointsProgress.nextTierName ? `${pointsProgress.ceiling} pts` : '∞'}</span>
          </div>
        </div>

        <div className="tier-roadmap" aria-label="Point tiers">
          {POINT_TIERS.map((tier) => {
            const reached = pointsProgress.points >= tier.min;
            const current = pointsProgress.level === tier.level;
            return (
              <div
                key={tier.level}
                className={`tier-node ${reached ? 'reached' : ''} ${current ? 'current' : ''}`}
              >
                <span className="tier-dot" style={{ background: reached ? tier.color : undefined }} />
                <span className="tier-name">{tier.name}</span>
                <span className="tier-min">{tier.min}+</span>
              </div>
            );
          })}
        </div>
      </section>

      <div className="ach-mid-grid">
        <StreakQuest streak={data.streak} />

        <article className="soft-panel quest-board">
          <div className="quest-board-head">
            <Target size={18} />
            <h2>Active quests</h2>
          </div>
          {nextQuests.length === 0 ? (
            <p className="quest-empty">All listed achievements unlocked — keep showing up.</p>
          ) : (
            <ul className="quest-list">
              {nextQuests.map((q) => (
                <li key={q.id}>
                  <div className="quest-copy">
                    <strong>{q.name}</strong>
                    <span>{q.description}</span>
                  </div>
                  <div className="quest-progress-wrap">
                    <div className="quest-bar">
                      <div style={{ width: `${q.progress}%` }} />
                    </div>
                    <span>
                      {q.current}/{q.target} · +{q.points}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="quest-actions">
            <Link to="/chat">Chat +3 pts</Link>
            <Link to="/journal">Journal +8 pts</Link>
            <Link to="/wellness">Self-care +15 pts</Link>
          </div>
        </article>
      </div>

      <section className="soft-panel breakdown-panel">
        <h2>How points add up</h2>
        <p className="breakdown-hint">
          Estimated from your activity. Exact bonuses also unlock when achievements complete.
        </p>
        <div className="breakdown-grid">
          {breakdown.map((row) => (
            <div key={row.label} className="breakdown-card">
              <span className="bd-label">{row.label}</span>
              <strong className="bd-value">+{row.value}</strong>
              <span className="bd-hint">{row.hint}</span>
            </div>
          ))}
          <div className="breakdown-card highlight">
            <span className="bd-label">Achievements unlocked</span>
            <strong className="bd-value">
              {data.stats.earnedCount}/{data.stats.totalCount}
            </strong>
            <span className="bd-hint">Each unlock adds bonus points</span>
          </div>
        </div>
      </section>

      <section className="stats-ribbon">
        <div className="soft-panel ribbon-item">
          <Flame size={18} />
          <div>
            <strong>{data.streak?.current || 0}</strong>
            <span>Day streak</span>
          </div>
        </div>
        <div className="soft-panel ribbon-item">
          <Star size={18} />
          <div>
            <strong>{data.stats.uniqueEmotions}</strong>
            <span>Emotions logged</span>
          </div>
        </div>
        <div className="soft-panel ribbon-item">
          <Shield size={18} />
          <div>
            <strong>{data.stats.selfCare}</strong>
            <span>Self-care done</span>
          </div>
        </div>
        <div className="soft-panel ribbon-item">
          <Zap size={18} />
          <div>
            <strong>{earned.length}</strong>
            <span>Badges earned</span>
          </div>
        </div>
      </section>

      <section>
        <div className="section-split">
          <div>
            <h2>Unlocked</h2>
            <p>{earned.length ? 'Celebrating quietly — you earned these.' : 'None yet — your first unlock is close.'}</p>
          </div>
        </div>
        <AchievementGrid achievements={earned.length ? earned : []} />
        {!earned.length && (
          <p className="achievements-empty" style={{ marginTop: '0.75rem' }}>
            Complete a chat or journal entry to start unlocking.
          </p>
        )}
      </section>

      <section>
        <div className="section-split">
          <div>
            <h2>Still ahead</h2>
            <p>Progress bars update as you use SereneMind.</p>
          </div>
        </div>
        <AchievementGrid achievements={locked} />
      </section>
    </div>
  );
};

export default Achievements;
