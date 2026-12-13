import React, { useEffect, useRef } from 'react';
import { LifeBuoy } from 'lucide-react';
import CrisisBanner from './CrisisBanner';
import './NeedHelp.css';

/** Always-visible entry point to helpline numbers. Works without the AI service. */
export const NeedHelpButton = ({ onClick, className = '' }) => (
  <button type="button" className={`need-help-btn ${className}`.trim()} onClick={onClick}>
    <LifeBuoy size={16} strokeWidth={1.9} />
    <span>Need help now?</span>
  </button>
);

/** Modal with the CrisisBanner (all helpline numbers). Closes on Escape or a backdrop click. */
export const NeedHelpDialog = ({ open, onClose }) => {
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    dialogRef.current?.focus();
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="need-help-overlay" onClick={onClose}>
      <div
        ref={dialogRef}
        className="need-help-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Get help now"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <CrisisBanner onDismiss={onClose} dismissLabel="Close" />
      </div>
    </div>
  );
};
