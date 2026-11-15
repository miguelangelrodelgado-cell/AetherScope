import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

/** Loading, error and warning messages with one consistent voice. */
export default function StatusMessage({ kind = 'loading', children, action, progress }) {
  if (kind === 'loading') {
    return (
      <div className="status status-loading" role="status">
        <div className="status-line"><RefreshCw size={15} className="spin" aria-hidden="true" /> <span>{children}</span></div>
        {progress != null && <div className="status-progress" aria-hidden="true"><span style={{ width: `${progress}%` }} /></div>}
      </div>
    );
  }
  return (
    <div className={`status status-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <div className="status-line"><AlertCircle size={15} aria-hidden="true" /> <span>{children}</span></div>
      {action}
    </div>
  );
}
