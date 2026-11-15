import React from 'react';
import { useHelp } from './HelpProvider.jsx';
import { getHelpEntry, getHelpUi } from '../../content/help/index.js';
import { useI18n } from '../../i18n/index.jsx';

/**
 * Discreet trigger of «¿Qué significa?».
 *  variant="icon" (default): a small «?» next to a label.
 *  variant="link": the text «¿Qué significa?» (or `children`).
 */
export default function HelpButton({ topic, context, variant = 'icon', children, className = '' }) {
  const { open, openTopic } = useHelp();
  const { locale } = useI18n();
  const ui = getHelpUi(locale);
  const entry = getHelpEntry(topic, {}, locale);
  const title = entry?.title ?? topic;

  return (
    <button
      type="button"
      className={`help-trigger help-trigger-${variant} ${className}`}
      aria-label={ui.triggerFor(title)}
      aria-haspopup="dialog"
      aria-expanded={openTopic === topic}
      title={variant === 'icon' ? ui.triggerFor(title) : undefined}
      onClick={event => { event.stopPropagation(); open(topic, context, event.currentTarget); }}
    >
      {variant === 'icon' ? <span aria-hidden="true">?</span> : (children ?? ui.trigger)}
    </button>
  );
}
