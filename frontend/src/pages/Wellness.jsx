import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import {
  Footprints,
  Droplets,
  Moon,
  Wind,
  Heart,
  TrendingUp,
  Activity,
  ArrowRight,
  Dumbbell,
  Sparkles,
} from 'lucide-react';
import api from '../api/axios';
import MoodTrendChart from '../components/MoodTrendChart';
import { SelfCarePanel } from '../components/WellbeingWidgets';
import { buildWellnessPlan } from '../utils/wellnessPlan';
import './Wellness.css';

const Wellness = () => {
  const { updateUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [completing, setCompleting] = useState(false);
  const [doneExercise, setDoneExercise] = useState(null);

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
      console.error('Failed to load wellness data', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const plan = useMemo(() => {
    if (!data) return null;
    const today = data.days?.[data.days.length - 1] || {};
    return buildWellnessPlan(data.days || [], {
      tone: today.tone,
      interactions: today.interactions,
      emotion: today.emotionLabel,
    });
  }, [data]);

  const handleSelfCareComplete = async () => {
    setCompleting(true);
    try {
      const res = await api.post('/self-care/complete');
      if (updateUser) {
        updateUser({
          points: res.data.points,
          streakCount: res.data.streakCount,
        });
      }
      await load();
    } catch (error) {
      console.error(error);
    } finally {
      setCompleting(false);
    }
  };

  if (loading || !data || !plan) {
    return (
      <div className="page-loader">
        <div className="spinner" />
      </div>
    );
  }

  const today = data.days[data.days.length - 1];

  return (
    <div className="wellness-container page-enter-active">
      <header className="wellness-header">
        <div>
          <p className="wellness-eyebrow">Wellness dashboard</p>
          <h1>Mood, movement &amp; care</h1>
          <p className="wellness-lead">{data.insight.headline}</p>
          <p className="wellness-detail">{data.insight.detail}</p>
        </div>
        <Link to="/achievements" className="wellness-achievements-link soft-panel">
          <Sparkles size={18} />
          <div>
            <span>Points &amp; quests</span>
            <strong>Open achievements</strong>
          </div>
          <ArrowRight size={16} />
        </Link>
      </header>

      <div className="kpi-grid">
        <div className="soft-panel kpi-card">
          <Activity size={18} className="kpi-glyph" />
          <div className="kpi-info">
            <span className="kpi-value">{plan.metrics.activeDays}/7</span>
            <span className="kpi-label">Active mood days</span>
          </div>
        </div>
        <div className="soft-panel kpi-card">
          <TrendingUp size={18} className="kpi-glyph" />
          <div className="kpi-info">
            <span className="kpi-value">{plan.metrics.trendDirection}</span>
            <span className="kpi-label">Weekly direction</span>
          </div>
        </div>
        <div className="soft-panel kpi-card">
          <Heart size={18} className="kpi-glyph" />
          <div className="kpi-info">
            <span className="kpi-value">
              {plan.metrics.avgScore != null ? plan.metrics.avgScore : '—'}
            </span>
            <span className="kpi-label">Avg mood score</span>
          </div>
        </div>
        <div className="soft-panel kpi-card">
          <Moon size={18} className="kpi-glyph" />
          <div className="kpi-info">
            <span className="kpi-value">{plan.metrics.journalDays}</span>
            <span className="kpi-label">Journal days this week</span>
          </div>
        </div>
      </div>

      <section className={`focus-banner tone-${plan.tone} soft-panel`}>
        <p className="focus-kicker">This week&apos;s focus</p>
        <h2>{plan.focus}</h2>
        <p>{plan.summary}</p>
        <p className="focus-avoid">
          <strong>Go easy on:</strong> {plan.avoid}
        </p>
      </section>

      <div className="wellness-main-grid">
        <div className="soft-panel chart-container">
          <h2 className="section-title">7-day mood trend</h2>
          <p className="section-hint">
            Hover points for emotion names. Use the day table below to read the week clearly.
          </p>
          <MoodTrendChart chartData={data.chartData} height={280} />

          <div className="mood-day-table">
            {data.days.map((day) => (
              <div key={day.date} className="mood-day-row">
                <span className="mdr-day">{day.weekday}</span>
                <span className="mdr-emotion">{day.emotionLabel}</span>
                <span className={`mdr-band tone-${day.tone}`}>
                  {day.interactions ? day.band : 'No data'}
                </span>
                <span className="mdr-count">
                  {day.interactions
                    ? `${day.interactions} signal${day.interactions === 1 ? '' : 's'}`
                    : '—'}
                </span>
              </div>
            ))}
          </div>

          {plan.topEmotions.length > 0 && (
            <div className="top-emotions">
              <h3>Most frequent emotions</h3>
              <div className="emotion-pills">
                {plan.topEmotions.map((e) => (
                  <span key={e.name} className="emotion-pill">
                    {e.name} · {e.count}d
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <SelfCarePanel
          card={data.selfCare}
          onComplete={handleSelfCareComplete}
          completing={completing}
        />
      </div>

      <section className="exercise-section">
        <div className="section-header-row">
          <div>
            <h2 className="section-title">Exercises for your mood trend</h2>
            <p className="section-hint">
              Suggested from this week&apos;s tone
              {today?.emotionLabel ? ` (today leaning ${today.emotionLabel})` : ''}.
              Mark one complete when you finish — it logs as self-care.
            </p>
          </div>
        </div>

        <div className="exercise-grid">
          {plan.exercises.map((ex, idx) => (
            <article key={ex.title} className="exercise-card soft-panel">
              <div className="exercise-card-top">
                <span className="exercise-icon">
                  {idx === 0 ? <Footprints size={18} /> : idx === 1 ? <Dumbbell size={18} /> : <Wind size={18} />}
                </span>
                <span className="exercise-meta">
                  {ex.duration} · {ex.intensity}
                </span>
              </div>
              <h3>{ex.title}</h3>
              <p className="exercise-why"><strong>Why:</strong> {ex.why}</p>
              <p className="exercise-how"><strong>How:</strong> {ex.how}</p>
              <button
                type="button"
                className={`exercise-done ${doneExercise === ex.title ? 'is-done' : ''}`}
                disabled={completing || doneExercise === ex.title}
                onClick={async () => {
                  await handleSelfCareComplete();
                  setDoneExercise(ex.title);
                }}
              >
                {doneExercise === ex.title ? 'Logged · +15 pts' : 'I did this'}
              </button>
            </article>
          ))}
        </div>
      </section>

      <section className="habits-section">
        <h2 className="section-title">Daily supports</h2>
        <p className="section-hint">Small habits matched to your current trend.</p>
        <div className="habits-grid">
          {plan.habits.map((h, i) => (
            <article key={h.title} className="habit-card soft-panel">
              <span className="habit-icon">
                {i === 0 ? <Droplets size={16} /> : i === 1 ? <Heart size={16} /> : <Moon size={16} />}
              </span>
              <h3>{h.title}</h3>
              <p>{h.detail}</p>
            </article>
          ))}
        </div>
      </section>

      <div className="wellness-footer-links">
        <Link to="/chat" className="wellness-link">Chat check-in <ArrowRight size={14} /></Link>
        <Link to="/journal" className="wellness-link">Write in journal <ArrowRight size={14} /></Link>
        <Link to="/achievements" className="wellness-link">View achievements <ArrowRight size={14} /></Link>
      </div>
    </div>
  );
};

export default Wellness;
