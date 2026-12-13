import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Home,
  Sparkles,
  Shield,
  BookOpen,
  MessageCircle,
  Heart,
  MapPin,
  Lock,
  Leaf,
  ArrowUpRight,
  Wind,
} from 'lucide-react';
import { APP_SHORT_NAME, APP_FULL_TITLE } from '../config/appName';
import './Landing.css';

const Landing = () => {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="landing-page">
      <div className="landing-pad">
        <main className="landing-shell">
          <div className="landing-atmosphere" aria-hidden="true" />
          <div className="landing-hatch" aria-hidden="true" />

          <header className={`landing-nav ${scrolled ? 'is-scrolled' : ''}`}>
            <Link to="/" className="landing-brand" aria-label="SereneMind home">
              <span className="brand-mark" aria-hidden="true">
                <Leaf size={18} strokeWidth={1.75} />
              </span>
              <span className="brand-name">SereneMind</span>
            </Link>

            <nav className="landing-nav-links" aria-label="Primary">
              <a href="#hero" className="nav-pill is-active">
                <Home size={14} strokeWidth={1.75} />
                Home
              </a>
              <a href="#features" className="nav-pill">
                <Sparkles size={14} strokeWidth={1.75} />
                Features
              </a>
              <a href="#privacy" className="nav-pill">
                <Shield size={14} strokeWidth={1.75} />
                Privacy
              </a>
              <a href="#support" className="nav-pill">
                <Heart size={14} strokeWidth={1.75} />
                Support
              </a>
            </nav>

            <div className="landing-nav-actions">
              <Link to="/signin" className="nav-text-link">
                Sign in
              </Link>
              <Link to="/signup" className="nav-cta">
                <ArrowUpRight size={14} strokeWidth={1.75} />
                Begin
              </Link>
              <button
                type="button"
                className="nav-menu-btn"
                aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((v) => !v)}
              >
                <span />
                <span />
              </button>
            </div>
          </header>

          {menuOpen && (
            <div className="landing-mobile-menu" role="dialog" aria-label="Mobile navigation">
              <a href="#hero" onClick={closeMenu}>Home</a>
              <a href="#features" onClick={closeMenu}>Features</a>
              <a href="#privacy" onClick={closeMenu}>Privacy</a>
              <a href="#support" onClick={closeMenu}>Support</a>
              <Link to="/signin" onClick={closeMenu}>Sign in</Link>
              <Link to="/signup" className="mobile-cta" onClick={closeMenu}>
                Begin your journey
              </Link>
            </div>
          )}

          {/* HERO */}
          <section id="hero" className="landing-hero">
            <div className="hero-copy">
              <p className="hero-eyebrow">{APP_SHORT_NAME}</p>
              <h1 className="hero-title">{APP_FULL_TITLE}</h1>
              <p className="hero-headline">
                A quiet place to feel heard —
                <span className="hero-accent"> without leaving your privacy behind.</span>
              </p>
              <p className="hero-support">
                Empathetic conversation, gentle journaling, and a clear path to real help —
                all processed locally on your server, never sent to the cloud.
              </p>
              <div className="hero-actions">
                <Link to="/signup" className="btn-primary">
                  <span className="btn-icon">
                    <ArrowUpRight size={12} strokeWidth={2} />
                  </span>
                  Start gently
                </Link>
                <a href="#features" className="btn-ghost">
                  See how it works
                </a>
              </div>
            </div>

            <div className="hero-stage" aria-hidden="true">
              <div className="float-card float-mood">
                <p className="float-label">Sensed emotion</p>
                <p className="float-value">Quiet relief</p>
                <div className="mood-bar">
                  <div className="mood-fill" />
                </div>
              </div>

              <div className="float-card float-breath">
                <div className="breath-bubble">
                  <Wind size={20} strokeWidth={1.5} />
                </div>
                <p className="float-value">Breathe with me</p>
                <p className="float-muted">In for four · out for six</p>
              </div>

              <div className="float-card float-privacy">
                <div className="float-icon soft-sage">
                  <Lock size={16} strokeWidth={1.75} />
                </div>
                <p className="float-value">Zero data egress</p>
                <p className="float-muted">AI stays on your server</p>
              </div>

              <div className="float-card float-journal">
                <div className="float-icon soft-calm">
                  <BookOpen size={16} strokeWidth={1.75} />
                </div>
                <p className="float-value">Today&apos;s entry</p>
                <p className="float-muted">Summarized with care</p>
              </div>

              <div className="float-card float-streak">
                <div className="float-icon soft-warmth">
                  <Leaf size={16} strokeWidth={1.75} />
                </div>
                <p className="float-value">4-day streak</p>
                <p className="float-muted">Showing up quietly</p>
              </div>
            </div>
          </section>

          {/* VALUE STRIP */}
          <div className="value-strip" aria-label="Core promises">
            <span><Shield size={16} strokeWidth={1.75} /> Private by design</span>
            <span><MessageCircle size={16} strokeWidth={1.75} /> Empathetic listening</span>
            <span><BookOpen size={16} strokeWidth={1.75} /> Reflective journaling</span>
            <span><MapPin size={16} strokeWidth={1.75} /> Real help nearby</span>
          </div>

          {/* FEATURES */}
          <section id="features" className="landing-section">
            <div className="section-intro">
              <span className="section-badge">
                <Sparkles size={14} strokeWidth={1.75} />
                What you&apos;ll find here
              </span>
              <h2>
                Support that feels human,
                <span className="text-accent"> stays private,</span>
                {' '}and knows its limits.
              </h2>
              <p>
                Four gentle spaces — conversation, reflection, wellness tracking,
                and a bridge to real professionals when you need more than AI.
              </p>
            </div>

            <div className="feature-grid">
              <article className="feature-card">
                <span className="feature-icon">
                  <MessageCircle size={20} strokeWidth={1.75} />
                </span>
                <h3>Empathic chat</h3>
                <p>
                  A companion that senses nuance across dozens of emotions —
                  then responds with warmth, never diagnosis.
                </p>
              </article>
              <article className="feature-card">
                <span className="feature-icon">
                  <BookOpen size={20} strokeWidth={1.75} />
                </span>
                <h3>Digital journal</h3>
                <p>
                  Free-write without pressure. Receive a compassionate summary
                  and a gentle read on your dominant mood.
                </p>
              </article>
              <article className="feature-card">
                <span className="feature-icon">
                  <Leaf size={20} strokeWidth={1.75} />
                </span>
                <h3>Wellness dashboard</h3>
                <p>
                  Soft 7-day mood trends, quiet streaks, and small daily
                  suggestions — celebration without the noise.
                </p>
              </article>
              <article className="feature-card">
                <span className="feature-icon">
                  <MapPin size={20} strokeWidth={1.75} />
                </span>
                <h3>Find real help</h3>
                <p>
                  Locate nearby professionals and emergency hotlines when AI
                  isn&apos;t enough — clear, calm, and ready.
                </p>
              </article>
              <article className="feature-card">
                <span className="feature-icon">
                  <Wind size={20} strokeWidth={1.75} />
                </span>
                <h3>Self-care cards</h3>
                <p>
                  When anxiety rises, the interface offers a breathing space —
                  a slow pulse, a short nudge, one kind next step.
                </p>
              </article>
              <article className="feature-card">
                <span className="feature-icon">
                  <Lock size={20} strokeWidth={1.75} />
                </span>
                <h3>Local AI engine</h3>
                <p>
                  Emotion understanding and responses run on your host —
                  chat and journal text never leave for a third-party API.
                </p>
              </article>
            </div>
          </section>

          {/* PRIVACY */}
          <section id="privacy" className="landing-section privacy-section">
            <div className="privacy-visual">
              <div className="privacy-panel">
                <div className="privacy-orb" aria-hidden="true" />
                <div className="privacy-stat-card">
                  <Shield size={22} strokeWidth={1.5} />
                  <p className="privacy-stat-title">Zero-data egress</p>
                  <p className="privacy-stat-copy">
                    Sensitive processing stays on the host. No OpenAI. No cloud LLM calls.
                  </p>
                </div>
              </div>
            </div>
            <div className="privacy-copy">
              <span className="section-badge">
                <Shield size={14} strokeWidth={1.75} />
                Built on trust
              </span>
              <h2>
                Your thoughts deserve a room
                <span className="text-accent"> that doesn&apos;t eavesdrop.</span>
              </h2>
              <p>
                SereneMind is designed around a hard boundary: emotional AI runs
                locally. You can use an anonymous alias — real names are never required.
              </p>
              <p>
                Passwords are hashed. Sessions are secured with JWT. And when the
                moment calls for a human, we point you toward verified local help —
                we never pretend to replace it.
              </p>
              <ul className="privacy-list">
                <li>No medical diagnosis or medication advice</li>
                <li>Crisis language triggers a clear referral path</li>
                <li>English-language support, intentionally focused</li>
              </ul>
            </div>
          </section>

          {/* SUPPORT / CTA */}
          <section id="support" className="landing-section cta-section">
            <div className="cta-card">
              <span className="section-badge on-soft">
                <Heart size={14} strokeWidth={1.75} />
                Ready when you are
              </span>
              <h2>Begin in your own time.</h2>
              <p>
                Create a private space with an alias you choose. No rush, no pressure —
                just a calmer place to land.
              </p>
              <div className="hero-actions">
                <Link to="/signup" className="btn-primary">
                  <span className="btn-icon">
                    <ArrowUpRight size={12} strokeWidth={2} />
                  </span>
                  Create your space
                </Link>
                <Link to="/signin" className="btn-ghost">
                  I already have an account
                </Link>
              </div>
              <p className="cta-disclaimer">
                SereneMind is a wellbeing companion, not a doctor or crisis service.
                If you are in immediate danger, contact local emergency services.
              </p>
            </div>
          </section>

          <footer className="landing-footer">
            <div className="footer-brand">
              <Leaf size={16} strokeWidth={1.75} />
              <span>SereneMind</span>
            </div>
            <p>{APP_FULL_TITLE} · Privacy first · Final Year Project</p>
          </footer>
        </main>
      </div>
    </div>
  );
};

export default Landing;
