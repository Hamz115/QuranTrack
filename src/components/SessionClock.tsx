import { useEffect, useState } from 'react';
import type { ClassData } from '../api';
import { elapsed, sessionTime } from '../lib/sessionClock';

export default function SessionClock({ row, listener, busy, change }: {
  row: Pick<ClassData,'created_at' | 'active_since' | 'ended_at' | 'tracked_seconds'>; listener: boolean; busy: boolean; change: () => Promise<void>;
}) {
  const [now, setNow] = useState(Date.now);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    setNow(Date.now());
    if (!row.active_since) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [row.active_since]);
  const duration = elapsed(row, now);
  return <div className="session-clock">
    <span>Created {sessionTime(row)} AST{row.ended_at ? ' · Ended' : ''}{duration && <strong> · {duration}</strong>}</span>
    {listener && row.ended_at !== undefined && (confirm && !row.ended_at ? <div role="group" aria-label="Confirm end session">
      <p>End this session? Your marks stay saved. You can resume anytime.</p>
      <button disabled={busy} onClick={() => setConfirm(false)}>Cancel</button>
      <button disabled={busy} onClick={async () => { await change(); setConfirm(false); }}>Confirm end</button>
    </div> : <button disabled={busy} onClick={() => row.ended_at ? void change() : setConfirm(true)}>{row.ended_at ? 'Resume session' : 'End session'}</button>)}
  </div>;
}
