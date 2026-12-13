import React, { useState, useEffect } from 'react';
import { Save, CheckCircle2, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';
import api from '../api/axios';
import EmotionTags from '../components/EmotionTags';
import CrisisBanner from '../components/CrisisBanner';
import './Journal.css';

// The AI summary comes back as paragraphs separated by blank lines.
const Paragraphs = ({ text, className }) =>
  text
    .split(/\n\s*\n/)
    .filter((p) => p.trim())
    .map((p, i) => (
      <p key={i} className={className}>
        {p.trim()}
      </p>
    ));

const ReflectionPrompt = ({ text }) =>
  text ? (
    <div className="reflection-prompt">
      <span className="reflection-prompt-label">Something to sit with</span>
      <p>{text}</p>
    </div>
  ) : null;

const EntryCard = ({ item, isExpanded, onToggle }) => (
  <div className={`journal-entry-card soft-panel ${isExpanded ? 'expanded' : ''}`}>
    <div className="entry-card-header" onClick={onToggle}>
      <div className="entry-meta">
        <span className="entry-date">
          {new Date(item.date).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })}
        </span>
        {item.emotions.length > 0 || item.secondaryEmotions.length > 0 ? (
          <EmotionTags emotions={item.emotions} secondary={item.secondaryEmotions} />
        ) : (
          <span className="entry-mood">reflective</span>
        )}
      </div>
      <button
        type="button"
        className="expand-btn"
        aria-label="Toggle entry"
        aria-expanded={isExpanded}
      >
        {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
      </button>
    </div>

    <div className={`entry-card-content ${isExpanded ? 'expanded' : ''}`}>
      <div className="entry-card-inner">
        <p className="entry-text">{item.text}</p>
        {item.crisis ? (
          <CrisisBanner message={item.reflection} />
        ) : (
          item.reflection && (
            <div className="entry-reflection">
              <span className="reflection-label">AI summary</span>
              <Paragraphs text={item.reflection} />
              <ReflectionPrompt text={item.reflectionPrompt} />
            </div>
          )
        )}
      </div>
    </div>
  </div>
);

const Journal = () => {
  const [entry, setEntry] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  // Result of the latest save: { summary, reflectionPrompt, crisis, emotions, secondary }
  const [latest, setLatest] = useState(null);
  const [pastEntries, setPastEntries] = useState([]);
  const [expandedId, setExpandedId] = useState(null);

  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  useEffect(() => {
    const fetchEntries = async () => {
      try {
        const response = await api.get('/journals');
        if (response.data) {
          const formattedEntries = response.data.map((item) => ({
            id: item._id,
            date: item.dateString,
            emotions: item.emotions || [],
            secondaryEmotions: [], // not stored server-side; only shown on a fresh save
            text: item.content,
            reflection: item.aiSummary,
            reflectionPrompt: item.reflectionPrompt || '',
            crisis: Boolean(item.crisis),
          }));
          setPastEntries(formattedEntries);
        }
      } catch (error) {
        console.error('Failed to load journals', error);
      }
    };
    fetchEntries();
  }, []);

  const handleSave = async () => {
    if (!entry.trim()) return;

    setIsSaving(true);
    setSaveSuccess(false);

    try {
      const response = await api.post('/journals', { text: entry });

      setIsSaving(false);
      setSaveSuccess(true);
      setLatest({
        summary: response.data.aiReflection,
        reflectionPrompt: response.data.reflection_prompt || '',
        crisis: Boolean(response.data.crisis),
        emotions: response.data.journal.emotions || [],
        secondary: response.data.secondary_emotions || [],
      });

      const newEntry = {
        id: response.data.journal._id,
        date: response.data.journal.dateString,
        emotions: response.data.journal.emotions || [],
        secondaryEmotions: response.data.secondary_emotions || [],
        text: response.data.journal.content,
        reflection: response.data.aiReflection,
        reflectionPrompt: response.data.reflection_prompt || '',
        crisis: Boolean(response.data.crisis),
      };
      // One journal per date: the server updates an existing same-day entry,
      // so replace that card in place instead of adding a duplicate.
      setPastEntries((prev) =>
        prev.some((e) => e.date === newEntry.date)
          ? prev.map((e) => (e.date === newEntry.date ? newEntry : e))
          : [newEntry, ...prev]
      );
      setEntry('');

      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (error) {
      console.error('Failed to save entry', error);
      setIsSaving(false);
    }
  };

  return (
    <div className="journal-container page-enter-active">
      <section className="editor-section">
        <div className="editor-header">
          <h2 className="today-date">{today}</h2>
          <p className="journal-prompt">
            Write freely — no polish needed. This page is yours alone.
          </p>
        </div>

        <div className="editor-wrapper">
          <textarea
            className="journal-textarea"
            placeholder="Start wherever you are..."
            value={entry}
            onChange={(e) => setEntry(e.target.value)}
            disabled={isSaving}
          />

          <div className="editor-actions">
            <button
              type="button"
              className={`save-btn ${saveSuccess ? 'success' : ''}`}
              onClick={handleSave}
              disabled={isSaving || !entry.trim() || saveSuccess}
            >
              {isSaving ? (
                <span className="spinner small" />
              ) : saveSuccess ? (
                <>
                  <CheckCircle2 size={16} /> Saved
                </>
              ) : (
                <>
                  <Save size={16} /> Save entry
                </>
              )}
            </button>
          </div>
        </div>

        {latest?.crisis && <CrisisBanner message={latest.summary} />}

        {latest && !latest.crisis && latest.summary && (
          <div className="ai-reflection-card animate-fade-in">
            <div className="reflection-header">
              <Sparkles size={16} /> Compassionate summary
            </div>
            <EmotionTags
              emotions={latest.emotions}
              secondary={latest.secondary}
              className="reflection-emotion-tags"
            />
            <Paragraphs text={latest.summary} className="reflection-body" />
            <ReflectionPrompt text={latest.reflectionPrompt} />
          </div>
        )}
      </section>

      <section className="past-entries-section">
        <h3 className="section-title">Past entries</h3>
        <div className="entries-list">
          {pastEntries.length === 0 ? (
            <p style={{ color: 'var(--color-text-muted)', fontSize: '0.9rem' }}>
              Your reflections will gather here.
            </p>
          ) : (
            pastEntries.map((item) => (
              <EntryCard
                key={item.id}
                item={item}
                isExpanded={expandedId === item.id}
                onToggle={() =>
                  setExpandedId((prev) => (prev === item.id ? null : item.id))
                }
              />
            ))
          )}
        </div>
      </section>
    </div>
  );
};

export default Journal;
