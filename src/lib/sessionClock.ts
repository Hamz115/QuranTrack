import type { ClassData } from '../api';

const clock = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Riyadh', hour: 'numeric', minute: '2-digit', hour12: true });
export function sessionTime(row: Pick<ClassData,'created_at'>) {
  return row.created_at ? clock.format(new Date(row.created_at)) : '';
}
export function newestFirst(a: ClassData, b: ClassData) {
  return b.date.localeCompare(a.date) || (Date.parse(b.created_at || '') || 0) - (Date.parse(a.created_at || '') || 0)
    || (b.created_at || '').localeCompare(a.created_at || '') || b.id.localeCompare(a.id);
}
export function elapsed(row: Pick<ClassData,'active_since' | 'tracked_seconds'>, now: number) {
  if (!row.active_since && !row.tracked_seconds) return '';
  const seconds = (row.tracked_seconds || 0) + (row.active_since ? Math.max(0, Math.floor((now - Date.parse(row.active_since)) / 1000)) : 0);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(v => String(v).padStart(2,'0')).join(':');
}
