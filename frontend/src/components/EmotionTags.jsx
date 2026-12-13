import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './EmotionTags.css';

const LONG_PRESS_MS = 450;
// Browsers fire emulated mouse events (mouseenter, click) right after a tap; within this
// window a click/hover is treated as part of the touch, not as a real mouse action.
const TOUCH_MOUSE_WINDOW_MS = 800;

/**
 * One emotion tag. The model's score is shown only as a tooltip ("Model confidence: 45%")
 * on hover, keyboard focus, tap or long-press. The tooltip is rendered in a portal so it
 * isn't clipped by containers with overflow: hidden (e.g. journal cards). Screen readers
 * get the same text from a visually hidden span inside the tag.
 */
const EmotionTag = ({ label, score, secondary = false }) => {
  const ref = useRef(null);
  const pressTimer = useRef(null);
  const longPressed = useRef(false);
  const lastTouch = useRef(0);
  const shownAtTouch = useRef(false);
  const [tipPos, setTipPos] = useState(null);

  const confidence = `Model confidence: ${Math.round(score * 100)}%`;
  const name = String(label).toLowerCase();

  const show = () => {
    const rect = ref.current?.getBoundingClientRect();
    if (rect) setTipPos({ x: rect.left + rect.width / 2, y: rect.top });
  };
  const hide = () => setTipPos(null);

  // While visible: hide on scroll/resize (position would be stale) or a tap elsewhere.
  useEffect(() => {
    if (!tipPos) return undefined;
    const onPointerDown = (e) => {
      if (!ref.current?.contains(e.target)) hide();
    };
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [tipPos]);

  useEffect(() => () => clearTimeout(pressTimer.current), []);

  const fromTouch = () => Date.now() - lastTouch.current < TOUCH_MOUSE_WINDOW_MS;
  const onMouseEnter = () => {
    if (!fromTouch()) show();
  };
  const onMouseLeave = () => {
    if (!fromTouch()) hide();
  };

  const onTouchStart = () => {
    lastTouch.current = Date.now();
    shownAtTouch.current = Boolean(tipPos);
    longPressed.current = false;
    pressTimer.current = setTimeout(() => {
      longPressed.current = true;
      show();
    }, LONG_PRESS_MS);
  };
  const cancelLongPress = () => clearTimeout(pressTimer.current);

  // Mouse users get the tooltip on hover, so a mouse click changes nothing. A tap toggles it,
  // based on whether it was open when the finger went down; a long-press just opens it.
  const onClick = () => {
    if (!fromTouch()) return;
    if (longPressed.current) {
      longPressed.current = false;
      return;
    }
    if (shownAtTouch.current) hide();
    else show();
  };

  return (
    <>
      <span
        ref={ref}
        className={`emotion-badge${secondary ? ' secondary' : ''}`}
        tabIndex={0}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        onFocus={show}
        onBlur={hide}
        onClick={onClick}
        onTouchStart={onTouchStart}
        onTouchEnd={cancelLongPress}
        onTouchMove={cancelLongPress}
      >
        {secondary ? `also: ${name}` : name}
        <span className="visually-hidden">, {confidence}</span>
      </span>
      {tipPos &&
        createPortal(
          <span
            className="emotion-tooltip"
            aria-hidden="true"
            style={{ left: tipPos.x, top: tipPos.y }}
          >
            {confidence}
          </span>,
          document.body
        )}
    </>
  );
};

/** Primary emotions as tags, plus lighter "also: fear" tags for secondary emotions.
 * Secondary emotions are display-only (never stored), so they exist only on fresh responses. */
const EmotionTags = ({ emotions = [], secondary = [], className = '' }) => {
  if (!emotions.length && !secondary.length) return null;

  return (
    <div className={`emotion-tags ${className}`.trim()}>
      {emotions.map((e) => (
        <EmotionTag key={e.label} label={e.label} score={e.score} />
      ))}
      {secondary.map((e) => (
        <EmotionTag key={e.label} label={e.label} score={e.score} secondary />
      ))}
    </div>
  );
};

export default EmotionTags;
