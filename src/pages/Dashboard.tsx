import { newestFirst, sessionTime } from '../lib/sessionClock';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import {
  getClasses,
  getMyContacts,
  type ClassData,
  type ContactListItem,
} from '../api';
import { formatPortionLabel } from '../lib/quran-utils';
import { AddReciterDialog, JournalAvatar, JournalPattern } from './Contacts';
import './JournalPages.css';

function Mistakes({ session }: { session: ClassData }) {
  const count = sessionMistakes(session);
  return <small className={count ? 'jr-count' : ''}>{count} {count === 1 ? 'mistake' : 'mistakes'}</small>;
}

function sessionContactName(session: ClassData) {
  const names = session.students?.map((student) => `${student.first_name} ${student.last_name}`.trim()).filter(Boolean);
  return names?.join(', ') || session.listener_name || 'QuranTrack session';
}

function formatSessionDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function sessionMistakes(session: ClassData) {
  if (typeof session.mistake_count === 'number') return session.mistake_count;
  const counts = session.mistake_counts;
  return counts ? counts.hifz + counts.sabqi + counts.revision : 0;
}

function performanceWeight(performance?: string | null) {
  const value = (performance || '').toLowerCase();
  if (value.includes('needs') || value.includes('poor')) return 30;
  if (value.includes('average') || value.includes('fair')) return 18;
  if (!value || value.includes('not rated')) return 8;
  return 0;
}

function sectionLabel(type: string) {
  if (type === 'revision') return 'Manzil';
  if (type === 'hifz') return 'Hifz';
  if (type === 'sabqi') return 'Sabqi';
  return type;
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [contacts, setContacts] = useState<ContactListItem[]>([]);
  const [listeningClasses, setListeningClasses] = useState<ClassData[]>([]);
  const [recitingClasses, setRecitingClasses] = useState<ClassData[]>([]);
  const [showAddContactModal, setShowAddContactModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasLoadIssue, setHasLoadIssue] = useState(false);

  const loadData = useCallback(() => Promise.allSettled([
    getMyContacts(),
    getClasses('listener'),
    getClasses('reciter'),
  ]).then(([contactsResult, listenerResult, reciterResult]) => {
    setHasLoadIssue(
      contactsResult.status === 'rejected'
      || listenerResult.status === 'rejected'
      || reciterResult.status === 'rejected',
    );

    if (contactsResult.status === 'fulfilled') setContacts(Array.isArray(contactsResult.value) ? contactsResult.value : []);
    if (listenerResult.status === 'fulfilled') setListeningClasses(Array.isArray(listenerResult.value) ? listenerResult.value : []);
    if (reciterResult.status === 'fulfilled') setRecitingClasses(Array.isArray(reciterResult.value) ? reciterResult.value : []);
  }), []);

  useEffect(() => {
    loadData().finally(() => setLoading(false));
  }, [loadData, user?.id]);

  const allSessions = useMemo(
    () => [...listeningClasses, ...recitingClasses].sort(newestFirst),
    [listeningClasses, recitingClasses],
  );

  const startOfWeek = useMemo(() => {
    const now = new Date();
    const start = new Date(now);
    start.setDate(now.getDate() - now.getDay());
    start.setHours(0, 0, 0, 0);
    return start;
  }, []);

  const listeningThisWeek = useMemo(
    () => listeningClasses.filter((session) => new Date(`${session.date}T00:00:00`) >= startOfWeek),
    [listeningClasses, startOfWeek],
  );

  const recitingThisWeek = useMemo(
    () => recitingClasses.filter((session) => new Date(`${session.date}T00:00:00`) >= startOfWeek),
    [recitingClasses, startOfWeek],
  );

  const reciterSummaries = useMemo(() => {
    return contacts.map((contact) => {
      const contactSessions = listeningClasses
        .filter((session) => session.students?.some((student) => student.id === contact.id)
          || sessionContactName(session).toLowerCase() === `${contact.first_name} ${contact.last_name}`.trim().toLowerCase())
        .sort(newestFirst);
      const latest = contactSessions[0];
      const latestMistakes = latest ? sessionMistakes(latest) : 0;
      const score = latestMistakes + performanceWeight(latest?.performance) + (latest?.notes ? 3 : 0);
      return { contact, sessions: contactSessions, latest, latestMistakes, score };
    }).sort((a, b) => b.score - a.score);
  }, [contacts, listeningClasses]);

  const attention = reciterSummaries.filter((item) => item.latest && item.score > 10);
  const recentSessions = allSessions.slice(0, 5);
  const recentNotes = allSessions
    .filter((session) => Boolean(session.notes?.trim()))
    .slice(0, 4);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  if (loading) {
    return <div className="approved-page dashboard-loading" role="status"><span className="spinner" /> Loading your workspace…</div>;
  }

  const plans = reciterSummaries.filter(item => item.latest).slice(0, 4);

  return (
    <div className="approved-page qt-journal">
      <header className="jr-heading jr-welcome">
        <h1>Assalamu alaikum, {user?.first_name || 'welcome back'}</h1>
        <div className="jr-actions">
          <button data-tour="add-student-btn" className="jr-secondary" onClick={() => setShowAddContactModal(true)}>Add Contact</button>
          <button data-tour="start-class-btn" className="jr-primary" onClick={() => navigate('/sessions?new=1')}><span aria-hidden="true">+</span> New Session</button>
        </div>
      </header>

      <section className="jr-emerald jr-week" aria-label="Recitation summary">
        <JournalPattern />
        <header>
          <h2 className="jr-kicker">This week</h2>
          <button type="button" onClick={handleRefresh} disabled={refreshing} title="Refresh data" aria-label="Refresh data">
            <span role="status">{refreshing ? 'Refreshing…' : hasLoadIssue ? 'Some data unavailable' : 'Live data'}</span>
            <svg aria-hidden="true" className={refreshing ? 'animate-spin' : ''} width="17" height="17" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M20 6v5h-5M4 18v-5h5m10.5-2a8 8 0 0 0-14-3M4.5 14a8 8 0 0 0 14 3" /></svg>
          </button>
        </header>
        <dl>
          <div><dt>Listening<span className="sr-only"> sessions</span></dt><dd>{listeningThisWeek.length}</dd></div>
          <div><dt>Reciting<span className="sr-only"> sessions</span></dt><dd>{recitingThisWeek.length}</dd></div>
          <div><dt>My mistakes</dt><dd>{recitingThisWeek.reduce((sum, session) => sum + sessionMistakes(session), 0)}</dd></div>
          <div><dt><span className="jr-wide">Mistakes </span>recorded</dt><dd>{listeningThisWeek.reduce((sum, session) => sum + sessionMistakes(session), 0)}</dd></div>
        </dl>
      </section>

      <div className="jr-overview">
        <div className="jr-stack">
          <section className="jr-panel">
            <header className="jr-title"><h2>Recent activity</h2><button onClick={() => navigate('/sessions')}>All sessions</button></header>
            {recentSessions.length ? recentSessions.map(session => {
              const assignment = session.assignments?.[0];
              const reciting = recitingClasses.some(item => item.id === session.id);
              const name = reciting ? session.listener_name || 'Your listener' : sessionContactName(session);
              return (
                <button key={session.id} className="jr-line" onClick={() => navigate(`/sessions/${session.id}`)}>
                  <JournalAvatar name={name} />
                  <span className="jr-copy">
                    <strong>{name}</strong>
                    <small>{reciting ? 'You recited' : 'You listened'} · {assignment ? formatPortionLabel(assignment) : 'No portion'}</small>
                  </span>
                  <span className="jr-end"><time dateTime={session.date}>{formatSessionDate(session.date)} · {sessionTime(session)}</time><Mistakes session={session} /></span>
                </button>
              );
            }) : <div className="jr-empty">Your listening and reciting sessions will appear here.</div>}
          </section>

          <section className="jr-panel">
            <header className="jr-title"><h2>My recitation</h2><button onClick={() => navigate('/sessions?view=reciting')}>Reciting history</button></header>
            {recitingClasses.slice(0, 4).map(session => {
              const assignment = session.assignments?.[0];
              return (
                <button key={session.id} className="jr-line" onClick={() => navigate(`/sessions/${session.id}`)}>
                  <JournalAvatar name={session.listener_name || 'Listener'} />
                  <span className="jr-copy">
                    <strong>{assignment ? formatPortionLabel(assignment) : 'Recitation session'}</strong>
                    <small>With {session.listener_name || 'your listener'} · {session.performance || 'Not rated'}</small>
                  </span>
                  <span className="jr-end"><time dateTime={session.date}>{formatSessionDate(session.date)} · {sessionTime(session)}</time><Mistakes session={session} /></span>
                </button>
              );
            })}
            {!recitingClasses.length && <div className="jr-empty">Sessions where another person listens to you will appear here.</div>}
          </section>
        </div>

        <div className="jr-stack">
          <section className="jr-panel">
            <header className="jr-title"><h2>Reciters to review</h2></header>
            {attention.length ? attention.slice(0, 4).map(({ contact, latest }) => {
              if (!latest) return null;
              const assignment = latest.assignments?.[0];
              const name = `${contact.first_name} ${contact.last_name}`.trim();
              return (
                <button key={contact.id} className="jr-line" onClick={() => navigate(`/sessions/${latest.id}`)}>
                  <JournalAvatar name={name} />
                  <span className="jr-copy">
                    <strong>{name}</strong>
                    <small>{assignment ? formatPortionLabel(assignment) : 'No portion assigned'} · {latest.performance || 'Not rated'}</small>
                  </span>
                  <span className="jr-end"><b>Review →</b><Mistakes session={latest} /></span>
                </button>
              );
            }) : <div className="jr-empty">No reciters need review right now.</div>}
          </section>

          <section className="jr-panel">
            <header className="jr-title"><h2>Listening plans</h2></header>
            {plans.length ? plans.map(({ contact, latest }) => {
              const name = `${contact.first_name} ${contact.last_name}`.trim();
              return (
                <article className="jr-plan" key={contact.id}>
                  <div className="jr-line">
                    <JournalAvatar name={name} />
                    <span className="jr-copy"><strong>{name}</strong><small>{latest && formatSessionDate(latest.date)}</small></span>
                    <button className="jr-link" onClick={() => navigate(`/sessions?new=1&student=${contact.id}`)}>Start next →</button>
                  </div>
                  <div className="jr-assignments">
                    {latest?.assignments?.length ? latest.assignments.map(assignment => (
                      <span key={assignment.id}><b>{sectionLabel(assignment.type)}</b> {formatPortionLabel(assignment)}</span>
                    )) : 'No portions assigned'}
                  </div>
                </article>
              );
            }) : <div className="jr-empty">Your reciters’ latest portions will appear here.</div>}
          </section>
        </div>

        <section className="jr-panel jr-notes">
          <header className="jr-title"><h2>Session notes</h2></header>
          {recentNotes.length ? recentNotes.map(session => (
            <button key={session.id} className="jr-line" onClick={() => navigate(`/sessions/${session.id}`)}>
              <span className="jr-copy"><strong>{sessionContactName(session)}</strong><small>{session.notes}</small></span>
              <time dateTime={session.date}>{formatSessionDate(session.date)} · {sessionTime(session)}</time>
            </button>
          )) : <div className="jr-empty">No follow-up notes yet.</div>}
        </section>
      </div>

      {showAddContactModal && (
        <AddReciterDialog contacts={contacts} onAdded={loadData} onClose={() => setShowAddContactModal(false)} />
      )}
    </div>
  );
}
