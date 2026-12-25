import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  addContact,
  getClasses,
  getMyContacts,
  lookupContact,
  removeContact,
  type ClassData,
  type ContactListItem,
  type ContactLookup,
} from '../api';
import { formatPortionLabel } from '../lib/quran-utils';
import ConfirmDialog from '../components/ConfirmDialog';
import { useTour } from '../contexts/TourContext';
import './JournalPages.css';

export function JournalAvatar({ name }: { name: string }) {
  // Match the stable colours in Sessions, even after filtering the list.
  const tone = Array.from(name.trim().toLowerCase())
    .reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 5, 0);
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('');
  return <span className="jr-avatar" aria-hidden="true" data-tone={tone}>{initials || 'QT'}</span>;
}

export function JournalPattern() {
  return (
    <svg aria-hidden="true" className="jr-pattern" viewBox="-100 -100 200 200" fill="none" stroke="currentColor" strokeWidth=".7">
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} transform={`rotate(${i * 30})`} d="M0 0 28-52 0-96-28-52ZM0-20 18-50 0-76-18-50Z" />
      ))}
    </svg>
  );
}

interface AddReciterProps {
  contacts: ContactListItem[];
  onAdded: () => Promise<void>;
  onClose: () => void;
}

// Keep both entry points on the same lookup and confirmation flow.
export function AddReciterDialog({ contacts, onAdded, onClose }: AddReciterProps) {
  const { isActive } = useTour();
  const dialog = useRef<HTMLDialogElement>(null);
  const [email, setEmail] = useState('');
  const [lookup, setLookup] = useState<ContactLookup | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'lookup' | 'add' | null>(null);

  useEffect(() => {
    const element = dialog.current!;
    // Driver.js needs its own overlay and controls above the dialog during the guide.
    if (isActive) element.show();
    else element.showModal();
    return () => element.close();
  }, [isActive]);

  const handleLookup = async () => {
    if (busy || !email.trim()) return;
    setBusy('lookup');
    setError('');
    setLookup(null);
    try {
      const result = await lookupContact(email.trim().toLowerCase());
      if (contacts.some(contact => contact.email.toLowerCase() === result.email.toLowerCase())) {
        setError('This user is already in your contacts');
      } else {
        setLookup(result);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No account found for that email.');
    } finally {
      setBusy(null);
    }
  };

  const handleAdd = async () => {
    if (!lookup || busy) return;
    setBusy('add');
    setError('');
    try {
      await addContact(lookup.email);
      await onAdded();
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to add contact.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <dialog ref={dialog} className="jr-add" data-tour="add-contact-dialog" aria-modal="true"
      aria-labelledby="add-reciter-heading" onCancel={event => {
        event.preventDefault();
        if (busy !== 'add') onClose();
      }}>
      <header className="jr-emerald">
        <JournalPattern />
        <div>
          <span className="jr-kicker">Contacts</span>
          <h2 id="add-reciter-heading">Add a reciter</h2>
        </div>
        <button type="button" data-tour="close-add-contact-dialog" onClick={onClose} disabled={busy === 'add'} aria-label="Close Add a reciter">×</button>
      </header>
      <form onSubmit={event => { event.preventDefault(); handleLookup(); }}>
        <p>If you’re listening, enter the email your reciter uses for QuranTrack.</p>
        <label htmlFor="reciter-email">Reciter’s email</label>
        <div className="jr-find">
          <input id="reciter-email" type="email" autoComplete="email" value={email} readOnly={!!busy}
            onChange={event => { setEmail(event.target.value); setLookup(null); setError(''); }}
            placeholder="reciter@example.com" />
          <button className="jr-primary" disabled={!email.trim() || !!busy}>{busy === 'lookup' ? 'Searching…' : 'Find account'}</button>
        </div>
        {error && <p className="jr-error" role="alert">{error}</p>}
        {lookup && (
          <div className="jr-result" aria-live="polite">
            <JournalAvatar name={lookup.display_name} />
            <span><strong>{lookup.display_name}</strong><small>{lookup.email}</small></span>
            <button type="button" className="jr-primary" onClick={handleAdd} disabled={!!busy}>{busy === 'add' ? 'Adding…' : 'Add contact'}</button>
          </div>
        )}
      </form>
    </dialog>
  );
}

function sessionDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function contactName(contact: ContactListItem) {
  return `${contact.first_name} ${contact.last_name}`.trim();
}

export default function Contacts() {
  const navigate = useNavigate();
  const [contacts, setContacts] = useState<ContactListItem[]>([]);
  const [sessions, setSessions] = useState<ClassData[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [working, setWorking] = useState(false);
  const [showRemoveConfirm, setShowRemoveConfirm] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 760px)').matches);
  const expandedRow = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 760px)');
    const update = () => setCompact(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    // Keep the actions in view when a row near the bottom of the phone opens.
    if (compact && showDetail) expandedRow.current?.scrollIntoView({ block: 'center' });
  }, [compact, selectedId, showDetail]);

  const loadData = useCallback(async () => {
    setError('');
    const [contactResult, sessionResult] = await Promise.allSettled([
      getMyContacts(),
      getClasses('listener'),
    ]);
    if (contactResult.status === 'fulfilled') {
      const next = Array.isArray(contactResult.value) ? contactResult.value : [];
      setContacts(next);
      setSelectedId((current) => next.some((item) => item.id === current) ? current : next[0]?.id || '');
    } else {
      setError('Unable to load contacts.');
    }
    if (sessionResult.status === 'fulfilled') setSessions(Array.isArray(sessionResult.value) ? sessionResult.value : []);
  }, []);

  useEffect(() => {
    loadData().finally(() => setLoading(false));
  }, [loadData]);

  const visibleContacts = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return contacts;
    return contacts.filter((contact) =>
      contactName(contact).toLowerCase().includes(term)
      || contact.email.toLowerCase().includes(term)
      || contact.student_id?.toLowerCase().includes(term),
    );
  }, [contacts, search]);

  const selected = contacts.find((contact) => contact.id === selectedId);
  const selectedSessions = sessions.filter((session) => session.students?.some((student) => student.id === selectedId));
  const latestSession = selectedSessions[0];
  const latestAssignment = latestSession?.assignments?.[0];
  const mistakes = selectedSessions.reduce((sum, session) => {
    if (typeof session.mistake_count === 'number') return sum + session.mistake_count;
    const counts = session.mistake_counts;
    return sum + (counts ? counts.hifz + counts.sabqi + counts.revision : 0);
  }, 0);

  const handleRemove = async () => {
    if (!selected) return;
    setWorking(true);
    try {
      await removeContact(selected.id);
      setShowRemoveConfirm(false);
      setShowDetail(false);
      await loadData();
    } catch (reason) {
      setShowRemoveConfirm(false);
      setError(reason instanceof Error ? reason.message : 'Unable to remove contact.');
    } finally {
      setWorking(false);
    }
  };

  const detail = selected && (
    <aside className="jr-panel jr-profile" aria-label="Contact details">
      <header className="jr-emerald">
        <JournalPattern />
        <JournalAvatar name={contactName(selected)} />
        <div><h2>{contactName(selected)}</h2><p>{selected.email}</p></div>
      </header>
      <dl>
        <div><dt>User code</dt><dd>{selected.student_id || 'Not assigned'}</dd></div>
        <div><dt>Added</dt><dd>{new Date(selected.added_at).toLocaleDateString()}</dd></div>
        <div><dt>Last session</dt><dd>{latestSession ? sessionDate(latestSession.date) : 'No session yet'}</dd></div>
        <div><dt>Current portion</dt><dd>{latestAssignment ? formatPortionLabel(latestAssignment) : 'Not assigned'}</dd></div>
        <div><dt>Mistakes</dt><dd>{mistakes}</dd></div>
      </dl>
      <div className="jr-profile-actions">
        <button className="jr-primary" onClick={() => navigate(`/sessions?new=1&student=${selected.id}`)}>New Session</button>
        <button className="jr-secondary" onClick={() => navigate(`/reports?contact=${selected.id}`)}>View Report</button>
        <button className="jr-remove" onClick={() => setShowRemoveConfirm(true)} disabled={working}>Remove Contact</button>
      </div>
    </aside>
  );

  return (
    <div className="approved-page qt-journal">
      <header className="jr-heading">
        <h1>Contacts</h1>
        <button className="jr-primary" onClick={() => setShowAdd(true)}>
          <span aria-hidden="true">+</span> Add Contact
        </button>
      </header>

      {error && <p className="jr-error" role="alert">{error}</p>}

      <section data-tour="contacts-summary" className="jr-summary" aria-label="Contact summary">
        <div><strong>{contacts.length}</strong><span>Active contacts</span></div>
        <div><strong>{sessions.length}</strong><span>Recorded sessions</span></div>
        <div><strong>{mistakes}</strong><span>{selected?.first_name ? `${selected.first_name}’s mistakes` : 'Contact mistakes'}</span></div>
      </section>

      <div data-tour="contacts-workspace" className="jr-directory">
        <section className="jr-panel jr-roster" aria-label="Reciters">
          <label className="jr-search">
            <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" /></svg>
            <input type="search" value={search} onChange={event => setSearch(event.target.value)}
              aria-label="Search contacts by name, email or ID" placeholder="Search by name, email or ID" />
          </label>
          <div className="jr-columns" aria-hidden="true">
            <span>Contact</span><span>Last session</span><span>Current portion</span><span>Sessions</span>
          </div>
          {loading ? <div className="jr-empty" role="status">Loading contacts…</div> : visibleContacts.map(contact => {
            const contactSessions = sessions.filter(session => session.students?.some(student => student.id === contact.id));
            const last = contactSessions[0];
            const portion = last?.assignments?.[0];
            const active = selectedId === contact.id;
            const expanded = active && showDetail;
            return (
              <div key={contact.id} className="jr-record" ref={expanded ? expandedRow : null}>
                <button className="jr-contact" type="button" aria-pressed={active} aria-expanded={compact ? expanded : undefined}
                  onClick={() => { setSelectedId(contact.id); setShowDetail(!compact || !expanded); }}>
                  <span className="jr-person">
                    <JournalAvatar name={contactName(contact)} />
                    <span className="jr-copy"><strong>{contactName(contact)}</strong><small>{contact.student_id || contact.email}</small></span>
                  </span>
                  <span className="jr-last">{last ? sessionDate(last.date) : 'No session'}</span>
                  <span className="jr-portion">{portion ? formatPortionLabel(portion) : 'Not assigned'}</span>
                  <span className="jr-total">{contactSessions.length}<span className="sr-only"> {contactSessions.length === 1 ? 'session' : 'sessions'}</span></span>
                </button>
                {compact && expanded && detail}
              </div>
            );
          })}
          {!loading && !visibleContacts.length && (
            <div className="jr-empty" role="status">
              {contacts.length ? 'No contacts match your search.' : 'Add a reciter to start your contact list.'}
            </div>
          )}
        </section>
        {!compact && detail}
      </div>

      <ConfirmDialog
        open={showRemoveConfirm && Boolean(selected)}
        eyebrow="Remove contact"
        title={`Remove ${selected ? contactName(selected) : 'this contact'}?`}
        message="This removes the person from your contacts. Their account is not deleted, and existing recitation history remains available."
        confirmLabel="Remove contact"
        busy={working}
        onCancel={() => setShowRemoveConfirm(false)}
        onConfirm={handleRemove}
      />

      {showAdd && <AddReciterDialog contacts={contacts} onAdded={loadData} onClose={() => setShowAdd(false)} />}
    </div>
  );
}
