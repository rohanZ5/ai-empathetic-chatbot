import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import {
  MessageSquare,
  BookOpen,
  MapPin,
  ArrowRight,
  Sparkles,
  Leaf,
  Trophy,
} from 'lucide-react';
import api from '../api/axios';
import MoodTrendChart from '../components/MoodTrendChart';
import { SelfCarePanel, StreakQuest } from '../components/WellbeingWidgets';
import './Dashboard.css';

const Dashboard = () => {
  const { user, updateUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [completing, setCompleting] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const response = await api.get('/dashboard');
      setData(response.data);
      if (response.data.user && updateUser) {
        updateUser({
          streakCount: response.data.user.streakCount,
          points: response.data.user.points,
        });
      }
    } catch (err) {
      console.error(err);
      setError('Could not load your mood dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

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
    } catch (err) {
      console.error(err);
    } finally {
      setCompleting(false);
    }
  };

  if (loading) {
    return (
      <div className="page-loader">
        <div className="spinner" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="dashboard-container">
        <p className="dash-error">{error || 'Something went wrong.'}</p>
      </div>
    );
  }

  return (
    <div className="dashboard-container page-enter-active">
      <header className="dashboard-header">
        <div>
          <p className="dash-eyebrow">Mood dashboard</p>
          <h1>Hello, {user?.name?.split(' ')[0] || 'friend'}</h1>
          <p className="dash-sub">{data.insight.headline}</p>
          <p className="dash-detail">{data.insight.detail}</p>
        </div>
        <div className="dash-points soft-panel">
          <Sparkles size={18} />
          <div>
            <span className="dash-points-label">Wellness points</span>
            <strong>{data.user?.points ?? user?.points ?? 0}</strong>
          </div>
        </div>
      </header>

      <div className="quick-actions">
        <Link to="/chat" className="quick-action">
          <MessageSquare size={18} /> Chat
        </Link>
        <Link to="/journal" className="quick-action">
          <BookOpen size={18} /> Journal
        </Link>
        <Link to="/wellness" className="quick-action">
          <Leaf size={18} /> Wellness
        </Link>
        <Link to="/achievements" className="quick-action">
          <Trophy size={18} /> Achievements
        </Link>
        <Link to="/find-help" className="quick-action">
          <MapPin size={18} /> Find help
        </Link>
      </div>

      <div className="dash-top-grid">
        <div className="soft-panel today-card">
          <p className="today-label">Today&apos;s emotional tone</p>
          <h2 className={`today-emotion tone-${data.today.tone}`}>
            {data.today.interactions > 0 ? data.today.emotion : 'Awaiting check-in'}
          </h2>
          <p className="today-band">
            {data.today.interactions > 0
              ? `Mood band: ${data.today.band} · ${data.today.interactions} signal${data.today.interactions === 1 ? '' : 's'} today`
              : 'Chat or journal to update today’s mood reading.'}
          </p>
          {data.today.interactions === 0 && (
            <Link to="/chat" className="today-cta">
              Start a check-in <ArrowRight size={15} />
            </Link>
          )}
        </div>

        <StreakQuest streak={data.streak} />
      </div>

      <div className="dash-main-grid">
        <section className="soft-panel chart-section">
          <div className="section-header">
            <div>
              <h2>7-day mood trend</h2>
              <p className="section-hint">
                Hover a point to see the emotion name, mood band, and how many signals were logged.
              </p>
            </div>
            <Link to="/wellness" className="view-all">
              Full wellness
            </Link>
          </div>

          <MoodTrendChart chartData={data.chartData} height={260} />

          <div className="day-legend">
            {data.days.map((day) => (
              <div key={day.date} className={`day-chip tone-${day.tone}`}>
                <span className="day-chip-day">{day.weekday}</span>
                <span className="day-chip-emotion">{day.emotionLabel}</span>
                <span className="day-chip-band">{day.interactions ? day.band : '—'}</span>
              </div>
            ))}
          </div>
        </section>

        <SelfCarePanel
          card={data.selfCare}
          onComplete={handleSelfCareComplete}
          completing={completing}
        />
      </div>

      <section className="dash-bottom-grid">
        <div className="soft-panel journals-section">
          <div className="section-header">
            <h2>Recent journal</h2>
            <Link to="/journal" className="view-all">
              Open journal
            </Link>
          </div>
          <div className="recent-journals-list">
            {data.recentJournals?.length ? (
              data.recentJournals.map((journal) => (
                <div key={journal.id} className="journal-preview-card">
                  <div className="journal-card-header">
                    <span className="journal-date">
                      {new Date(journal.date).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                    <span className="mood-badge">{journal.mood}</span>
                  </div>
                  <p className="journal-preview-text">{journal.preview}</p>
                </div>
              ))
            ) : (
              <div className="empty-state">
                <p>No journal entries yet.</p>
                <Link to="/journal" className="action-link">
                  Write entry <ArrowRight size={16} />
                </Link>
              </div>
            )}
          </div>
        </div>

        <Link to="/achievements" className="soft-panel achievements-teaser">
          <div className="section-header">
            <h2>Achievements</h2>
            <span className="view-all">Open quests</span>
          </div>
          <p className="teaser-copy">
            Level up with points, streaks, and unlockable care badges — now on a
            separate gamified page.
          </p>
          <div className="teaser-cta">
            <Trophy size={16} /> View achievements <ArrowRight size={14} />
          </div>
        </Link>
      </section>
    </div>
  );
};

export default Dashboard;
