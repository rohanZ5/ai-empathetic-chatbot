import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Leaf, Shield, Lock, UserRound, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import api from '../api/axios';
import { validateRegistration, MIN_PASSWORD_LENGTH } from '../utils/validation';
import './Auth.css';

const SignUp = () => {
  const [alias, setAlias] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({}); // field -> inline message
  const { login } = useAuth();
  const navigate = useNavigate();

  const clearFieldError = (field) =>
    setFieldErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const errors = validateRegistration({ alias, email, password });
    setFieldErrors(errors);
    const firstInvalid = ['alias', 'email', 'password'].find((f) => errors[f]);
    if (firstInvalid) {
      document.getElementById(`signup-${firstInvalid}`)?.focus();
      return;
    }

    setLoading(true);
    const cleanEmail = email.trim();
    try {
      await api.post('/register', { name: alias, email: cleanEmail, password });
      const loginResponse = await api.post('/login', { email: cleanEmail, password });
      login(loginResponse.data.user, loginResponse.data.token);
      navigate('/dashboard');
    } catch (err) {
      const { field, error: message } = err.response?.data || {};
      if (field && message) {
        // Server-side rule (same as the client's): show it under the field.
        setFieldErrors({ [field]: message });
        document.getElementById(`signup-${field}`)?.focus();
      } else {
        setError(message || 'Could not create your account. Please try again.');
      }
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
                <h1>Begin gently. Stay private.</h1>
                <p>
                  Create a space with an alias you choose — real names are never
                  required. Your reflections stay yours.
                </p>

                <div className="auth-aside-points">
                  <div className="auth-point">
                    <span className="auth-point-icon">
                      <UserRound size={18} strokeWidth={1.75} />
                    </span>
                    <div>
                      <h3>Anonymous aliases</h3>
                      <p>Show up as whoever feels safest for you.</p>
                    </div>
                  </div>
                  <div className="auth-point">
                    <span className="auth-point-icon">
                      <Shield size={18} strokeWidth={1.75} />
                    </span>
                    <div>
                      <h3>Zero data egress</h3>
                      <p>Emotion AI and responses run locally — not in the cloud.</p>
                    </div>
                  </div>
                  <div className="auth-point">
                    <span className="auth-point-icon">
                      <Lock size={18} strokeWidth={1.75} />
                    </span>
                    <div>
                      <h3>Secured credentials</h3>
                      <p>Passwords are hashed; sessions use JWT authentication.</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <p className="auth-aside-note">
              By creating an account you acknowledge SereneMind does not diagnose
              conditions or replace professional care.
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
                <h2>Create your space</h2>
                <p>A few details — then a quieter place to land.</p>
              </div>

              <form className="auth-form" onSubmit={handleSubmit} noValidate>
                {error && <div className="auth-error" role="alert">{error}</div>}

                <div className="auth-field">
                  <label htmlFor="signup-alias">Preferred alias</label>
                  <input
                    id="signup-alias"
                    type="text"
                    autoComplete="nickname"
                    required
                    placeholder="e.g. River"
                    value={alias}
                    onChange={(e) => { setAlias(e.target.value); clearFieldError('alias'); }}
                    aria-invalid={Boolean(fieldErrors.alias)}
                    aria-describedby={fieldErrors.alias ? 'signup-alias-error' : undefined}
                  />
                  <span className="field-hint">Use any name that feels comfortable — it does not need to be real.</span>
                  {fieldErrors.alias && <span id="signup-alias-error" className="field-error">{fieldErrors.alias}</span>}
                </div>

                <div className="auth-field">
                  <label htmlFor="signup-email">Email</label>
                  <input
                    id="signup-email"
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => { setEmail(e.target.value); clearFieldError('email'); }}
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={fieldErrors.email ? 'signup-email-error' : undefined}
                  />
                  {fieldErrors.email && <span id="signup-email-error" className="field-error">{fieldErrors.email}</span>}
                </div>

                <div className="auth-field">
                  <label htmlFor="signup-password">Password</label>
                  <input
                    id="signup-password"
                    type="password"
                    autoComplete="new-password"
                    required
                    placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); clearFieldError('password'); }}
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={fieldErrors.password ? 'signup-password-error' : undefined}
                  />
                  {fieldErrors.password && <span id="signup-password-error" className="field-error">{fieldErrors.password}</span>}
                </div>

                <button type="submit" className="auth-submit" disabled={loading}>
                  {loading ? <span className="auth-spinner" aria-label="Creating account" /> : 'Create account'}
                </button>
              </form>

              <p className="auth-switch">
                Already have a space?
                <Link to="/signin">Sign in</Link>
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

export default SignUp;
