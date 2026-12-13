import React from 'react';
import { Link } from 'react-router-dom';
import { Phone, AlertCircle } from 'lucide-react';
import {
  RESCUE_EMERGENCY,
  POLICE_EMERGENCY,
  NATIONAL_HELPLINE,
  UMANG_HELPLINE,
  tel,
} from '../config/helplines';
import './CrisisBanner.css';

/**
 * Clearly visible support card with helpline actions.
 * `message`: optional text shown first (e.g. the helpline message returned by the AI service).
 * `onDismiss`: optional; renders a dismiss button with `dismissLabel` when given.
 */
const CrisisBanner = ({ message, onDismiss, dismissLabel = 'Dismiss' }) => (
  <div className="crisis-banner" role="alert">
    <div className="crisis-banner-icon">
      <AlertCircle size={22} strokeWidth={1.75} />
    </div>
    <div className="crisis-banner-copy">
      <h3>You deserve real support right now</h3>
      {message && <p className="crisis-banner-message">{message}</p>}
      <p>
        If you are in immediate danger in Pakistan, call Rescue {RESCUE_EMERGENCY} or
        Police {POLICE_EMERGENCY}. For support, call the national helpline {NATIONAL_HELPLINE} or
        Umang at {UMANG_HELPLINE}, or find nearby hospitals.
      </p>
      <div className="crisis-actions">
        <a className="crisis-btn primary" href={tel(RESCUE_EMERGENCY)}>
          <Phone size={15} /> Rescue {RESCUE_EMERGENCY}
        </a>
        <a className="crisis-btn primary" href={tel(POLICE_EMERGENCY)}>
          <Phone size={15} /> Police {POLICE_EMERGENCY}
        </a>
        <a className="crisis-btn secondary" href={tel(NATIONAL_HELPLINE)}>
          Helpline {NATIONAL_HELPLINE}
        </a>
        <a className="crisis-btn secondary" href={tel(UMANG_HELPLINE)}>
          Umang {UMANG_HELPLINE}
        </a>
        <Link className="crisis-btn secondary" to="/find-help">
          Find help nearby
        </Link>
        {onDismiss && (
          <button type="button" className="crisis-dismiss" onClick={onDismiss}>
            {dismissLabel}
          </button>
        )}
      </div>
    </div>
  </div>
);

export default CrisisBanner;
