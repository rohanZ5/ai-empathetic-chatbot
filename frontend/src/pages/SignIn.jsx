import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Leaf, Shield, Lock, Heart, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import api from '../api/axios';
import './Auth.css';

const SignIn = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await api.post('/login', { email, password });
      login(response.data.user, response.data.token);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || 'Sign in failed. Please check your details and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-pad">
        <div className="auth-shell">
          <aside className="auth-aside">
            <div className="auth-aside-top">
              <Link to="/" className="auth-brand-link">
                <span className="auth-brand-mark">
                  <Leaf size={18} strokeWidth={1.75} />
                </span>
                <span className="auth-brand-name">SereneMind</span>
              </Link>

              <div className="auth-aside-copy">
                <h1>Welcome back to your quiet space.</h1>
                <p>
                  Pick up where you left off — private chat, journaling, and gentle
                  wellness tracking, still yours alone.
                </p>

                <div className="auth-aside-points">
                  <div className="auth-point">
                    <span className="auth-point-icon">
                      <Shield size={18} strokeWidth={1.75} />
                    </span>
                    <div>
                      <h3>Private by design</h3>
                      <p>Sensitive AI processing stays on the host server.</p>
                    </div>
                  </div>
                  <div className="auth-point">
                    <span className="auth-point-icon">
                      <Heart size={18} strokeWidth={1.75} />
                    </span>
                    <div>
                      <h3>Empathy without judgment</h3>
                      <p>A companion that listens for nuance, not labels.</p>
                    </div>
                  </div>
                  <div className="auth-point">
                    <span className="auth-point-icon">
                      <Lock size={18} strokeWidth={1.75} />
                    </span>
                    <div>
                      <h3>Your pace</h3>
                      <p>No rush. Return whenever you need a softer landing.</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <p className="auth-aside-note">
              SereneMind is a wellbeing companion, not a medical service. If you are
              in crisis, please reach out to local emergency help.
            </p>
          </aside>

          <main className="auth-main">
            <div className="auth-mobile-brand">
              <Link to="/" className="auth-brand-link">
                <span className="auth-brand-mark">
                  <Leaf size={18} strokeWidth={1.75} />
                </span>
                <span className="auth-brand-name">SereneMind</span>
              </Link>
            </div>

            <div className="auth-card">
              <div className="auth-card-header">
                <h2>Sign in</h2>
                <p>Enter your details to return to your sanctuary.</p>
              </div>

              <form className="auth-form" onSubmit={handleSubmit}>
                {error && <div className="auth-error" role="alert">{error}</div>}

                <div className="auth-field">
                  <label htmlFor="signin-email">Email</label>
                  <input
                    id="signin-email"
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>

                <div className="auth-field">
                  <div className="auth-field-row">
                    <label htmlFor="signin-password">Password</label>
                    <button type="button" className="forgot-password">
                      Forgot password?
                    </button>
                  </div>
                  <input
                    id="signin-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>

                <button type="submit" className="auth-submit" disabled={loading}>
                  {loading ? <span className="auth-spinner" aria-label="Signing in" /> : 'Enter sanctuary'}
                </button>
              </form>

              <p className="auth-switch">
                New here?
                <Link to="/signup">Create an account</Link>
              </p>

              <Link to="/" className="auth-back">
                <ArrowLeft size={14} strokeWidth={1.75} />
                Back to home
              </Link>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
};

export default SignIn;
