import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import HelpPanel from './HelpPanel.jsx';

const HelpContext = createContext(null);

/**
 * «¿Qué significa?» — one panel for the whole app. Any component opens it
 * with a topic id and an optional context (formatted values on screen).
 */
export function HelpProvider({ children }) {
  const [state, setState] = useState(null); // { topic, context, anchor, history }
  const triggerRef = useRef(null);

  const open = useCallback((topic, context, trigger) => {
    triggerRef.current = trigger ?? null;
    const rect = trigger?.getBoundingClientRect?.();
    setState({ topic, context: context ?? {}, anchor: rect ? { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right } : null, history: [] });
  }, []);

  const close = useCallback(() => {
    setState(null);
    // Return focus to the element that opened the panel.
    const trigger = triggerRef.current;
    if (trigger && document.contains(trigger)) setTimeout(() => trigger.focus({ preventScroll: true }), 0);
  }, []);

  const goTo = useCallback(topic => {
    // Related topics open without the original context (its values belong to the first topic).
    setState(current => (current ? { ...current, history: [...current.history, { topic: current.topic, context: current.context }], topic, context: {} } : current));
  }, []);

  const back = useCallback(() => {
    setState(current => {
      if (!current?.history.length) return current;
      const previous = current.history[current.history.length - 1];
      return { ...current, ...previous, history: current.history.slice(0, -1) };
    });
  }, []);

  const value = useMemo(() => ({ open, close, openTopic: state?.topic ?? null }), [open, close, state?.topic]);

  return (
    <HelpContext.Provider value={value}>
      {children}
      {state && <HelpPanel {...state} onClose={close} onNavigate={goTo} onBack={back} />}
    </HelpContext.Provider>
  );
}

export function useHelp() {
  const context = useContext(HelpContext);
  if (!context) throw new Error('useHelp must be used inside HelpProvider.');
  return context;
}
