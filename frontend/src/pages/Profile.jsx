import React, { useEffect, useRef, useState } from 'react';
import { Camera, Trash2, Save, UserRound, Mail, Leaf, Sparkles } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import api from '../api/axios';
import './Profile.css';

const compressImage = (file, maxSize = 400, quality = 0.82) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

const Profile = () => {
  const { user, updateUser } = useAuth();
  const fileRef = useRef(null);

  const [name, setName] = useState(user?.name || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatar, setAvatar] = useState(user?.avatar || '');
  const [email, setEmail] = useState(user?.email || '');
  const [stats, setStats] = useState({
    streakCount: user?.streakCount || 0,
    points: user?.points || 0,
    journalCount: 0,
    chatMessages: 0,
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.get('/me');
        setName(res.data.name || '');
        setBio(res.data.bio || '');
        setAvatar(res.data.avatar || '');
        setEmail(res.data.email || '');
        setStats({
          streakCount: res.data.streakCount || 0,
          points: res.data.points || 0,
          journalCount: res.data.journalCount || 0,
          chatMessages: res.data.chatMessages || 0,
        });
        updateUser?.({
          name: res.data.name,
          email: res.data.email,
          avatar: res.data.avatar || '',
          bio: res.data.bio || '',
          streakCount: res.data.streakCount,
          points: res.data.points,
        });
      } catch (err) {
        console.error(err);
        setError('Could not load your profile.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const askForPhoto = () => {
    if (!avatar) {
      const wants = window.confirm(
        'Add a profile photo (DP)?\n\nYou can upload a picture now, or cancel and keep your initials.'
      );
      if (!wants) return;
    }
    fileRef.current?.click();
  };

  const onFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file (JPG, PNG, or WebP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Please choose an image under 5MB.');
      return;
    }

    try {
      setError('');
      const dataUrl = await compressImage(file);
      setAvatar(dataUrl);
      setDirty(true);
      setMessage('Photo ready — tap Save profile to keep it.');
    } catch {
      setError('Could not process that image. Try another one.');
    }
  };

  const removePhoto = () => {
    if (!avatar) return;
    if (!window.confirm('Remove your profile photo?')) return;
    setAvatar('');
    setDirty(true);
    setMessage('Photo removed — tap Save profile to confirm.');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');

    try {
      const res = await api.patch('/me', {
        name,
        bio,
        avatar,
        removeAvatar: !avatar,
      });
      updateUser?.(res.data.user);
      setDirty(false);
      setMessage('Profile saved.');
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save profile.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="page-loader">
        <div className="spinner" />
      </div>
    );
  }

  const initials = (name || 'U').charAt(0).toUpperCase();

  return (
    <div className="profile-page page-enter-active">
      <header className="profile-header">
        <p className="profile-eyebrow">Your profile</p>
        <h1>Personalize your space</h1>
        <p>
          Add a display photo, choose the alias you want others (and yourself) to see,
          and keep a short note about where you are in your journey.
        </p>
      </header>

      <div className="profile-layout">
        <section className="soft-panel profile-card">
          <div className="avatar-block">
            <button
              type="button"
              className="avatar-btn"
              onClick={askForPhoto}
              aria-label={avatar ? 'Change profile photo' : 'Add profile photo'}
            >
              {avatar ? (
                <img src={avatar} alt="Your profile" className="avatar-img" />
              ) : (
                <span className="avatar-fallback">{initials}</span>
              )}
              <span className="avatar-camera">
                <Camera size={16} />
              </span>
            </button>

            <div className="avatar-actions">
              <button type="button" className="profile-secondary-btn" onClick={askForPhoto}>
                <Camera size={15} />
                {avatar ? 'Change photo' : 'Add photo'}
              </button>
              {avatar && (
                <button type="button" className="profile-danger-btn" onClick={removePhoto}>
                  <Trash2 size={15} />
                  Remove
                </button>
              )}
            </div>
            <p className="avatar-hint">JPG or PNG · we resize it for you</p>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={onFileChange}
          />

          <form className="profile-form" onSubmit={handleSave}>
            {error && (
              <div className="profile-alert error" role="alert">
                {error}
              </div>
            )}
            {message && !error && (
              <div className="profile-alert ok" role="status">
                {message}
              </div>
            )}

            <div className="profile-field">
              <label htmlFor="profile-alias">
                <UserRound size={14} /> Preferred alias
              </label>
              <input
                id="profile-alias"
                type="text"
                value={name}
                maxLength={40}
                required
                placeholder="e.g. River"
                onChange={(e) => {
                  setName(e.target.value);
                  setDirty(true);
                }}
              />
              <span className="field-hint">This is how SereneMind greets you — a real name is never required.</span>
            </div>

            <div className="profile-field">
              <label htmlFor="profile-email">
                <Mail size={14} /> Email
              </label>
              <input id="profile-email" type="email" value={email} disabled />
              <span className="field-hint">Email is used to sign in and cannot be changed here.</span>
            </div>

            <div className="profile-field">
              <label htmlFor="profile-bio">About you</label>
              <textarea
                id="profile-bio"
                rows={4}
                maxLength={280}
                value={bio}
                placeholder="A short note for yourself — optional."
                onChange={(e) => {
                  setBio(e.target.value);
                  setDirty(true);
                }}
              />
              <span className="field-hint">{bio.length}/280</span>
            </div>

            <button type="submit" className="profile-save-btn" disabled={saving || !dirty}>
              {saving ? (
                <span className="spinner small" />
              ) : (
                <>
                  <Save size={16} /> Save profile
                </>
              )}
            </button>
          </form>
        </section>

        <aside className="profile-side">
          <div className="soft-panel profile-stats">
            <h2>Your activity</h2>
            <div className="profile-stat-row">
              <Leaf size={16} />
              <span>Care streak</span>
              <strong>{stats.streakCount} days</strong>
            </div>
            <div className="profile-stat-row">
              <Sparkles size={16} />
              <span>Wellness points</span>
              <strong>{stats.points}</strong>
            </div>
            <div className="profile-stat-row">
              <span className="stat-dot" />
              <span>Journal entries</span>
              <strong>{stats.journalCount}</strong>
            </div>
            <div className="profile-stat-row">
              <span className="stat-dot" />
              <span>Messages sent</span>
              <strong>{stats.chatMessages}</strong>
            </div>
          </div>

          <div className="soft-panel profile-privacy">
            <h2>Privacy note</h2>
            <p>
              Your alias and photo stay on your SereneMind account. Chat and journal
              content are never sent to third-party AI APIs.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default Profile;
