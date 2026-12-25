import { newestFirst, sessionTime } from '../lib/sessionClock';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import { useTour } from '../contexts/TourContext';
import { deleteClass, getClasses, getMyStudents, createClass, getSurahs, updateClassNotes, getSuggestedPortions } from '../api';
import type { StudentListItem, ClassData, SuggestedPortions, SuggestedPortion } from '../api';
import PortionPicker from '../components/PortionPicker';
import { formatPortionLabel } from '../lib/quran-utils';
import { invalidateCache } from '../lib/cache';
import ConfirmDialog from '../components/ConfirmDialog';

interface SurahInfo {
  number: number;
  englishName: string;
  name: string;
  numberOfAyahs: number;
}

interface SinglePortion {
  id: string;
  mode: 'page' | 'surah' | 'juz';
  startSurah: number;
  endSurah: number;
  startAyah: string;
  endAyah: string;
}

interface PortionConfig {
  enabled: boolean;
  portions: SinglePortion[];
}

// Toggle Switch - extracted to avoid focus loss from re-renders
function ToggleSwitch({ enabled, onChange }: { enabled: boolean; onChange: (v: boolean) => void; color: string; darkMode: boolean }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!enabled)}
      className={`new-session-include-toggle ${enabled ? 'enabled' : ''}`}
      aria-pressed={enabled}
    >
      <span className="new-session-include-indicator" aria-hidden="true">{enabled ? '✓' : '+'}</span>
      <span>{enabled ? 'Included' : 'Add section'}</span>
    </button>
  );
}

// PortionSelector - extracted to avoid focus loss from re-renders
function PortionSelector({
  label,
  prior,
  description,
  toggleColor,
  config,
  setConfig,
  darkMode,
  surahList,
  modalBodyRef
}: {
  label: string;
  prior?: SuggestedPortions;
  description: string;
  borderColor: string;
  toggleColor: string;
  config: PortionConfig;
  setConfig: (c: PortionConfig) => void;
  darkMode: boolean;
  surahList: SurahInfo[];
  modalBodyRef: React.RefObject<HTMLDivElement | null>;
}) {
  const updatePortion = (portionId: string, updates: Partial<SinglePortion>) => {
    const scrollTop = modalBodyRef.current?.scrollTop || 0;
    setConfig({
      ...config,
      portions: config.portions.map(p => p.id === portionId ? { ...p, ...updates } : p)
    });
    requestAnimationFrame(() => {
      if (modalBodyRef.current) {
        modalBodyRef.current.scrollTop = scrollTop;
      }
    });
  };

  const createDefaultPortion = (): SinglePortion => ({
    id: Math.random().toString(36).substr(2, 9),
    mode: 'page',
    startSurah: 1,
    endSurah: 1,
    startAyah: '',
    endAyah: '',
  });

  const addPortion = () => {
    setConfig({
      ...config,
      portions: [...config.portions, createDefaultPortion()]
    });
  };

  const removePortion = (portionId: string) => {
    if (config.portions.length > 1) {
      setConfig({
        ...config,
        portions: config.portions.filter(p => p.id !== portionId)
      });
    }
  };

  // Determine data-tour attribute based on label
  const tourAttr = label.startsWith('Hifz') ? 'hifz-section'
    : label.startsWith('Sabqi') ? 'sabqi-toggle'
    : label.startsWith('Revision') ? 'manzil-toggle'
    : undefined;

  const sectionKey = label.startsWith('Hifz') ? 'HIFZ' : label.startsWith('Sabqi') ? 'SABQI' : 'MANZIL';

  const previous: SuggestedPortion | null | undefined = prior?.[sectionKey === 'HIFZ' ? 'hifz' : sectionKey === 'SABQI' ? 'sabqi' : 'manzil'];
  const ranges = previous ? [previous, ...(previous.additional ?? [])] : [];
  return (
    <section data-tour={tourAttr} className={`new-session-portion-section ${config.enabled ? 'enabled' : ''}`}>
      <header className="new-session-portion-section-header">
        <div className="new-session-section-identity">
          <span className="new-session-section-key">{sectionKey === 'HIFZ' ? '01' : sectionKey === 'SABQI' ? '02' : '03'}</span>
          <div>
            <h3>{sectionKey === 'HIFZ' ? 'Hifz' : sectionKey === 'SABQI' ? 'Sabqi' : 'Manzil'}</h3>
            <p>{description}</p>
          </div>
        </div>
        <ToggleSwitch enabled={config.enabled} onChange={(v) => setConfig({ ...config, enabled: v })} color={toggleColor} darkMode={darkMode} />
      </header>

      {config.enabled && (
        <div className="new-session-portion-section-body">
          {previous && prior?.last_class && <button type="button" className="qt-reuse-range"
            onClick={() => setConfig({ enabled: true, portions: ranges.map((r, index) => ({
              id: `prior-${index}`, mode: 'surah', startSurah: r.start_surah, endSurah: r.end_surah,
              startAyah: r.start_ayah?.toString() || '', endAyah: r.end_ayah?.toString() || '',
            })) })}>
            Use last session · {prior.last_class.date} · {ranges.map(r => `${r.start_surah}:${r.start_ayah || 1}–${r.end_surah}:${r.end_ayah || 'end'}`).join(', ')}
          </button>}
          {config.portions.map((portion, index) => {
            return (
              <div key={portion.id} className="new-session-portion-editor">
                {config.portions.length > 1 && <div className="new-session-portion-editor-head">
                  <span>Portion {index + 1}</span>
                  <button type="button" onClick={() => removePortion(portion.id)}>Remove</button>
                </div>}

                <PortionPicker value={portion} mode={portion.mode} surahs={surahList}
                  onChange={next => updatePortion(portion.id, next)} />
              </div>
            );
          })}

          <button
            type="button"
            onClick={addPortion}
            className="new-session-add-portion"
          >
            <span aria-hidden="true">+</span> Add another range
          </button>
        </div>
      )}
    </section>
  );
}

export default function TeacherClasses() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { darkMode } = useTheme();
  const { user } = useAuth();
  const { isActive: isTourActive } = useTour();
  const [classes, setClasses] = useState<ClassData[]>([]);
  const [recitingClasses, setRecitingClasses] = useState<ClassData[]>([]);
  const [students, setStudents] = useState<StudentListItem[]>([]);
  const [surahList, setSurahList] = useState<SurahInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'listening' | 'reciting'>('listening');

  // Modal state
  const [showNewClassModal, setShowNewClassModal] = useState(false);
  const [modalStep, setModalStep] = useState<1 | 2>(1);
  const [selectedStudents, setSelectedStudents] = useState<string[]>([]);
  const [classDate, setClassDate] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Notes modal state
  const [showNotesModal, setShowNotesModal] = useState(false);
  const [notesClassId, setNotesClassId] = useState<string | null>(null);
  const [notesText, setNotesText] = useState('');
  const [notesSaving, setNotesSaving] = useState(false);

  // Auto-select student if ?report=ID, or open modal if ?new=1
  useEffect(() => {
    if (searchParams.get('view') === 'reciting') setActiveTab('reciting');

    const reportStudentId = searchParams.get('report');
    if (reportStudentId) {
      navigate(`/reports?contact=${reportStudentId}`, { replace: true });
      return;
    }

    if (searchParams.get('new') === '1') {
      setShowNewClassModal(true);

      // Pre-select students if provided in URL and skip to step 2
      const studentIds = searchParams.getAll('student');
      if (studentIds.length > 0) {
        setSelectedStudents(studentIds);
        setModalStep(2); // Skip to portion selection since students are already selected
      }

      // Remove the query params from URL
      setSearchParams({});
    }
  }, [navigate, searchParams, setSearchParams]);

  // Portion configuration mode: 'same' for all students, 'per-student' for individual
  const [portionMode, setPortionMode] = useState<'same' | 'per-student'>('same');
  const [activeStudentId, setActiveStudentId] = useState<string | null>(null);

  const [historyById, setHistoryById] = useState<Record<string, SuggestedPortions>>({});

  // Portion configuration - shared (for 'same' mode) or per-student (for 'per-student' mode)
  // Keep the original full Al-Mulk assignment, not a misleading page number.
  const createDefaultPortion = (): SinglePortion => ({
    id: String(Date.now()),
    mode: 'surah',
    startSurah: 67,
    endSurah: 67,
    startAyah: '',
    endAyah: '',
  });

  // Default configs (used when mode is 'same' or as fallback)
  const [hifzConfig, setHifzConfig] = useState<PortionConfig>({ enabled: false, portions: [createDefaultPortion()] });
  const [sabqiConfig, setSabqiConfig] = useState<PortionConfig>({ enabled: false, portions: [createDefaultPortion()] });
  const [revisionConfig, setRevisionConfig] = useState<PortionConfig>({ enabled: false, portions: [createDefaultPortion()] });

  // Per-student configs: Map of student_id -> { hifz, sabqi, revision }
  const [perStudentConfigs, setPerStudentConfigs] = useState<Record<string, {
    hifz: PortionConfig;
    sabqi: PortionConfig;
    revision: PortionConfig;
  }>>({});

  // Ref for modal scroll preservation
  const modalBodyRef = useRef<HTMLDivElement>(null);

  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [studentFilter, setStudentFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState<'all' | 'hifz' | 'sabqi' | 'revision'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');

  useEffect(() => setStudentFilter('all'), [activeTab]);

  const refreshData = useCallback(async () => {
    // Load each independently so one failure doesn't break everything
    const [classesResult, reciterResult, studentsResult, surahsResult] = await Promise.allSettled([
      getClasses('listener'),
      getClasses('reciter'),
      getMyStudents(),
      getSurahs()
    ]);

    if (classesResult.status === 'fulfilled') setClasses(classesResult.value);
    else console.error('Failed to load listener classes:', classesResult.reason);

    if (reciterResult.status === 'fulfilled') setRecitingClasses(reciterResult.value);
    else console.error('Failed to load reciter classes:', reciterResult.reason);

    if (studentsResult.status === 'fulfilled') setStudents(studentsResult.value);
    else console.error('Failed to load students:', studentsResult.reason);

    if (surahsResult.status === 'fulfilled') setSurahList(surahsResult.value);
    else console.error('Failed to load surahs:', surahsResult.reason);
  }, []);

  useEffect(() => {
    refreshData().finally(() => setLoading(false));
  }, [refreshData, user?.id]);

  const toggleStudent = (id: string) => {
    setPortionMode('same');
    setHifzConfig({ enabled: false, portions: [createDefaultPortion()] });
    setSabqiConfig({ enabled: false, portions: [createDefaultPortion()] });
    setRevisionConfig({ enabled: false, portions: [createDefaultPortion()] });
    setSelectedStudents(prev =>
      prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id]
    );
  };

  const resetModal = () => {
    setShowNewClassModal(false);
    setModalStep(1);
    setSelectedStudents([]);
    setPortionMode('same');
    setActiveStudentId(null);
    setHifzConfig({ enabled: false, portions: [createDefaultPortion()] });
    setSabqiConfig({ enabled: false, portions: [createDefaultPortion()] });
    setRevisionConfig({ enabled: false, portions: [createDefaultPortion()] });
    setPerStudentConfigs({});
    // Reset date to today (local time)
    const now = new Date();
    setClassDate(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`);
    // Clear cache so next modal open re-fetches fresh data
    setHistoryById({});
  };

  // Initialize per-student configs when switching to per-student mode
  const initPerStudentConfigs = () => {
    const configs: Record<string, { hifz: PortionConfig; sabqi: PortionConfig; revision: PortionConfig }> = {};
    selectedStudents.forEach(studentId => {
      configs[studentId] = perStudentConfigs[studentId] ?? {
        hifz: { enabled: false, portions: [createDefaultPortion()] },
        sabqi: { enabled: false, portions: [createDefaultPortion()] },
        revision: { enabled: false, portions: [createDefaultPortion()] },
      };
    });
    setPerStudentConfigs(configs);
    if (selectedStudents.length > 0) {
      setActiveStudentId(selectedStudents[0]);
    }
  };

  // Get the current student's config (for per-student mode)
  const getActiveStudentConfig = () => {
    if (!activeStudentId || !perStudentConfigs[activeStudentId]) {
      return {
        hifz: { enabled: false, portions: [createDefaultPortion()] },
        sabqi: { enabled: false, portions: [createDefaultPortion()] },
        revision: { enabled: false, portions: [createDefaultPortion()] },
      };
    }
    return perStudentConfigs[activeStudentId];
  };

  // Update the active student's config
  const updateActiveStudentConfig = (type: 'hifz' | 'sabqi' | 'revision', config: PortionConfig) => {
    if (!activeStudentId) return;
    setPerStudentConfigs(prev => ({
      ...prev,
      [activeStudentId]: {
        ...prev[activeStudentId],
        [type]: config,
      },
    }));
  };

  // Suggestions never write to the draft. Reuse requires an explicit tap.
  useEffect(() => {
    if (modalStep !== 2) return;
    let cancelled = false;
    setHistoryById({});
    for (const id of selectedStudents) {
      getSuggestedPortions(id).then(data => {
        if (!cancelled) setHistoryById(prev => ({ ...prev, [id]: data }));
      }).catch(err => console.error('Could not load last session', err));
    }
    return () => { cancelled = true; };
  }, [modalStep, selectedStudents]);
  const prior = portionMode === 'per-student' ? historyById[activeStudentId ?? '']
    : selectedStudents.length === 1 ? historyById[selectedStudents[0]] : undefined;

  const handleCreateClass = async () => {
    setCreating(true);
    try {
      // Use the selected date (local time) for both date and day
      const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      // Parse classDate as local (not UTC) by splitting YYYY-MM-DD
      const [y, m, d] = classDate.split('-').map(Number);
      const selectedDate = new Date(y, m - 1, d);

      // Build assignments array from enabled portions
      const assignments: Array<{
        type: string;
        start_surah: number;
        end_surah: number;
        start_ayah?: number;
        end_ayah?: number;
        student_id?: string;
      }> = [];

      const addPortions = (config: PortionConfig, type: string, studentId?: string) => {
        if (config.enabled) {
          config.portions.forEach(p => {
            assignments.push({
              type,
              start_surah: p.startSurah,
              end_surah: p.endSurah,
              start_ayah: p.startAyah ? parseInt(p.startAyah) : undefined,
              end_ayah: p.endAyah ? parseInt(p.endAyah) : undefined,
              student_id: studentId,
            });
          });
        }
      };

      if (portionMode === 'same') {
        // Same portions for all students (student_id = undefined means all)
        addPortions(hifzConfig, 'hifz');
        addPortions(sabqiConfig, 'sabqi');
        addPortions(revisionConfig, 'revision');
      } else {
        // Per-student portions - add assignments for each student
        Object.entries(perStudentConfigs).forEach(([studentId, config]) => {
          addPortions(config.hifz, 'hifz', studentId);
          addPortions(config.sabqi, 'sabqi', studentId);
          addPortions(config.revision, 'revision', studentId);
        });
      }

      const result = await createClass({
        date: classDate,
        day: days[selectedDate.getDay()],
        student_ids: selectedStudents,
        assignments
      });

      if (result.id) {
        resetModal();
        navigate(`/sessions/${result.id}`);
      } else if ('detail' in result) {
        setCreateError((result as { detail: string }).detail);
      }
    } catch (err) {
      console.error('Error creating class:', err);
      setCreateError(err instanceof Error ? err.message : 'The session could not be created.');
    } finally {
      setCreating(false);
    }
  };

  const selectedStudentNames = selectedStudents
    .map(id => students.find(s => s.id === id))
    .filter(Boolean)
    .map(s => `${s!.first_name} ${s!.last_name}`)
    .join(', ');

  const [compactHistory, setCompactHistory] = useState(() => window.matchMedia('(max-width: 760px)').matches);
  const [deleteTarget, setDeleteTarget] = useState<ClassData | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const confirmDelete = async () => {
    if (!deleteTarget || deleting || activeTab !== 'listening' || isTourActive) return;
    setDeleting(true);
    try {
      await deleteClass(deleteTarget.id);
      invalidateCache('classes');
      setClasses(rows => rows.filter(row => row.id !== deleteTarget.id));
      setRecitingClasses(rows => rows.filter(row => row.id !== deleteTarget.id));
      setExpandedSession(null);
    } catch {
      setDeleteError(true);
    } finally {
      setDeleteTarget(null);
      setDeleting(false);
    }
  };
  const [expandedSession, setExpandedSession] = useState<string | null>(null);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 760px)');
    const update = () => setCompactHistory(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  useEffect(() => setExpandedSession(null), [activeTab, studentFilter, sectionFilter, statusFilter, dateFrom, dateTo, searchQuery]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterCount = [studentFilter !== 'all', dateFrom, dateTo, sectionFilter !== 'all', statusFilter !== 'all'].filter(Boolean).length;
  const activeSessions = activeTab === 'listening' ? classes : recitingClasses;
  const sessionPeople = useMemo(() => {
    const people = new Map<string, string>();
    activeSessions.forEach((session) => {
      if (activeTab === 'listening') {
        session.students?.forEach((student) => people.set(student.id, `${student.first_name} ${student.last_name}`));
      } else if (session.listener_name) {
        people.set(session.listener_name, session.listener_name);
      }
    });
    return Array.from(people, ([id, name]) => ({ id, name }));
  }, [activeSessions, activeTab]);

  // Keep the same person’s colour when the list is filtered or reordered.
  const personTone = (name: string) => Array.from(name.trim().toLowerCase())
    .reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 5, 0);

  const getSessionMistakeCount = (session: ClassData) => {
    if (typeof session.mistake_count === 'number') return session.mistake_count;
    const counts = session.mistake_counts;
    return counts ? counts.hifz + counts.sabqi + counts.revision : 0;
  };

  const matchingSessions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return activeSessions.filter((session) => {
      if (studentFilter !== 'all') {
        const matchesPerson = activeTab === 'listening'
          ? session.students?.some((student) => student.id === studentFilter)
          : session.listener_name === studentFilter;
        if (!matchesPerson) return false;
      }
      if (sectionFilter !== 'all' && !session.assignments.some((assignment) => assignment.type === sectionFilter)) return false;
      if (statusFilter === 'published' && !session.is_published) return false;
      if (statusFilter === 'draft' && session.is_published) return false;
      if (!query) return true;

      const contactNames = session.students?.map((student) => `${student.first_name} ${student.last_name}`).join(' ')
        || session.listener_name
        || '';
      const portions = session.assignments.map(formatPortionLabel).join(' ');
      return `${contactNames} ${portions} ${session.notes || ''} ${session.performance || ''}`
        .toLowerCase()
        .includes(query);
    });
  }, [activeSessions, activeTab, searchQuery, sectionFilter, statusFilter, studentFilter]);

  const filteredSessions = useMemo(() => matchingSessions.filter(({ date }) =>
    (!dateFrom || date >= dateFrom) && (!dateTo || date <= dateTo)), [matchingSessions, dateFrom, dateTo]);

  const history = useMemo(() => [...filteredSessions].sort(newestFirst), [filteredSessions]);
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const midnight = new Date(today);
    midnight.setHours(24, 0, 0, 0);
    const timer = window.setTimeout(() => setToday(new Date()), midnight.getTime() - Date.now());
    return () => window.clearTimeout(timer);
  }, [today]);
  const dayHeading = (date: Date) => {
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const day = date.toDateString() === today.toDateString() ? 'Today'
      : date.toDateString() === yesterday.toDateString() ? 'Yesterday'
      : date.toLocaleDateString('en-GB', { weekday: 'long' });
    const stamp = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short',
      year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
    return `${day} · ${stamp}`;
  };

  // The date shortcuts must stay stable while the user switches days.
  const week = useMemo(() => {
    if (compactHistory) return [];
    const totals = new Map<string, number>();
    let last = '';
    for (const { date } of matchingSessions) {
      totals.set(date, (totals.get(date) || 0) + 1);
      if (date > last) last = date;
    }
    if (!last) return [];
    return Array.from({ length: 7 }, (_, i) => {
      const day = new Date(`${last}T00:00:00Z`);
      day.setUTCDate(day.getUTCDate() - 6 + i);
      const key = day.toISOString().slice(0, 10);
      return { key, count: totals.get(key) || 0, label: day.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }),
        stamp: day.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) };
    });
  }, [compactHistory, matchingSessions]);
  const peak = Math.max(1, ...week.map(day => day.count));
  const latest = history[0];
  const sessionName = (session: ClassData) => activeTab === 'reciting'
    ? session.listener_name || 'Listener'
    : session.students?.map(person => `${person.first_name} ${person.last_name}`.trim()).join(', ') || 'Contact unavailable';

  const sessionMetrics = useMemo(() => {
    const mistakeTotal = activeSessions.reduce((sum, session) => sum + getSessionMistakeCount(session), 0);
    const contacts = new Set<string>();
    const performanceScores: number[] = [];
    const performanceMap: Record<string, number> = {
      'Needs Work': 1,
      Good: 2,
      'Very Good': 3,
      Excellent: 4,
    };

    activeSessions.forEach((session) => {
      session.students?.forEach((student) => {
        contacts.add(student.id);
        if (student.performance && performanceMap[student.performance]) {
          performanceScores.push(performanceMap[student.performance]);
        }
      });
      if (!session.students?.length && session.listener_name) contacts.add(session.listener_name);
      if (session.performance && performanceMap[session.performance]) {
        performanceScores.push(performanceMap[session.performance]);
      }
    });

    const average = performanceScores.length
      ? performanceScores.reduce((sum, score) => sum + score, 0) / performanceScores.length
      : 0;
    const averageLabel = average >= 3.5
      ? 'Excellent'
      : average >= 2.5
        ? 'Very Good'
        : average >= 1.5
          ? 'Good'
          : average > 0
            ? 'Needs Work'
            : 'Not rated';

    return {
      sessions: activeSessions.length,
      mistakes: mistakeTotal,
      contacts: contacts.size,
      averageLabel,
    };
  }, [activeSessions]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-slate-400">Loading sessions...</div>
      </div>
    );
  }

  const roleTabs = (
    <div className="approved-session-mode" role="tablist" aria-label="Session role">
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'listening'}
        onClick={() => setActiveTab('listening')}
        className={activeTab === 'listening' ? 'active' : ''}
      >
        Listening (مستمع)
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'reciting'}
        onClick={() => setActiveTab('reciting')}
        className={activeTab === 'reciting' ? 'active' : ''}
      >
        Reciting (قارئ)
      </button>
    </div>
  );

  return (
    <div className="approved-page approved-sessions-page">
      <header className="approved-page-header">
        <div>
          <div className="flex flex-wrap items-center gap-4">
            <h1 className="approved-page-title">Sessions</h1>
            {!compactHistory && roleTabs}
            <span className="sr-only" role="status">{refreshing ? 'Refreshing data' : ''}</span>
          </div>

        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              setRefreshing(true);
              invalidateCache('classes');
              invalidateCache('contacts');
              await refreshData();
              setRefreshing(false);
            }}
            disabled={refreshing}
            className="desktop-icon-button"
            title="Refresh data"
            aria-label="Refresh session data"
          >
            <svg className={`w-5 h-5 ${refreshing ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>
          {activeTab === 'listening' && (
            <button
              type="button"
              data-tour="start-class-btn"
              onClick={() => setShowNewClassModal(true)}
              className="approved-primary-button"
            >
              <span className="text-lg leading-none">+</span>
              New Session
            </button>
          )}
        </div>
      </header>

      {compactHistory && roleTabs}

      {sessionPeople.length > 0 && (
        <div className="journal-people" role="group" aria-label={activeTab === 'listening' ? 'Filter by reciter' : 'Filter by listener'}>
          <button type="button" aria-pressed={studentFilter === 'all'} onClick={() => setStudentFilter('all')}>
            <span aria-hidden="true">✦</span>All
          </button>
          {sessionPeople.map(({ id, name }) => (
            <button key={id} type="button" data-tone={personTone(name)} title={name} aria-label={name} aria-pressed={studentFilter === id}
              onClick={() => setStudentFilter(studentFilter === id ? 'all' : id)}>
              <span aria-hidden="true">{name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('')}</span>
              <b>{name}</b>
            </button>
          ))}
        </div>
      )}
      <div className="journal-overview">
        {latest && (
          <button type="button" className="journal-latest" onClick={() => navigate(`/sessions/${latest.id}`)}>
            <svg aria-hidden="true" viewBox="-100 -100 200 200" fill="none" stroke="currentColor" strokeWidth="0.7">
              {Array.from({ length: 12 }, (_, i) => <path key={i} transform={`rotate(${i * 30})`} d="M0 0 28-52 0-96-28-52ZM0-20 18-50 0-76-18-50Z" />)}
            </svg>
            <small>Latest session · {sessionTime(latest)} · {new Date(`${latest.date}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</small>
            <strong>{sessionName(latest)}</strong>
            <span>{latest.assignments[0] ? formatPortionLabel(latest.assignments[0]) : 'No portion assigned'}{latest.assignments.length > 1 && ` +${latest.assignments.length - 1} more`}</span>
            <b>Open session <span aria-hidden="true">→</span></b>
          </button>
        )}
        {week.length > 0 && (
          <section className="journal-week" aria-label="Session activity by day">
            <header><h2>Session activity</h2><span>{week[0].stamp} – {week[6].stamp}</span></header>
            <div className="week-days">
              {week.map(({ key, count, label, stamp }) => {
                const selected = dateFrom === key && dateTo === key;
                return (
                  <button type="button" key={key} disabled={!count} aria-pressed={selected}
                    aria-label={`${stamp}: ${count} sessions`} title={`${stamp} · ${count} sessions`}
                    onClick={() => { setDateFrom(selected ? '' : key); setDateTo(selected ? '' : key); }}>
                    <strong>{count || '–'}</strong>
                    <span><i style={{ height: `${100 * count / peak}%` }} /></span>
                    {label}
                  </button>
                );
              })}
            </div>
            <button type="button" className="week-reset" disabled={!dateFrom && !dateTo}
              onClick={() => { setDateFrom(''); setDateTo(''); }}>
              {dateFrom || dateTo ? 'Show all dates' : 'Select a day to filter history'}
            </button>
          </section>
        )}
        <details className="journal-stats" open={!compactHistory}>
          <summary>All {activeTab} sessions · {sessionMetrics.sessions}</summary>
          <section className="approved-card approved-session-metrics">
            <div>
              <span className="approved-session-metric-icon">▣</span>
              <strong>{sessionMetrics.sessions}</strong>
              <small>Sessions</small>
            </div>
            <div>
              <span className="approved-session-metric-icon">◎</span>
              <strong>{sessionMetrics.mistakes}</strong>
              <small>Mistakes</small>
            </div>
            <div>
              <span className="approved-session-metric-icon">♙</span>
              <strong>{sessionMetrics.contacts}</strong>
              <small>{activeTab === 'listening' ? 'Reciters' : 'Listeners'}</small>
            </div>
            <div>
              <span className="approved-session-metric-icon">⌁</span>
              <strong className="!text-lg">{sessionMetrics.averageLabel}</strong>
              <small>Average performance</small>
            </div>
          </section>

        </details>
      </div>
      <h2 className="journal-history-title">Session history</h2>
      <section className="approved-card approved-session-table">
        <div className="approved-session-filters">
          <label className="approved-session-search">
            <span className="sr-only">Search sessions</span>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
            <input type="search" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search sessions" title="Search by contact, portion or note" />
          </label>
          <button type="button" className="session-filter-toggle" aria-expanded={filtersOpen}
            aria-controls="session-options" onClick={() => setFiltersOpen(open => !open)}>
            {filtersOpen ? 'Done' : 'Filters'}{filterCount > 0 && ` (${filterCount})`}
          </button>
          <div id="session-options" className={filtersOpen ? 'session-options expanded' : 'session-options'}>
            <label>
              <span className="sr-only">{activeTab === 'listening' ? 'Reciter' : 'Listener'}</span>
              <select className="approved-input" value={studentFilter} onChange={(event) => setStudentFilter(event.target.value)}>
                <option value="all">All {activeTab === 'listening' ? 'reciters' : 'listeners'}</option>
                {sessionPeople.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
              </select>
            </label>
            <label>
              <span className="sr-only">From date</span>
              <input className="approved-input" type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} title="From date" />
            </label>
            <label>
              <span className="sr-only">To date</span>
              <input className="approved-input" type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} title="To date" />
            </label>
            <label>
              <span className="sr-only">Section</span>
              <select className="approved-input" value={sectionFilter} onChange={(event) => setSectionFilter(event.target.value as typeof sectionFilter)}>
                <option value="all">All sections</option>
                <option value="hifz">Hifz</option>
                <option value="sabqi">Sabqi</option>
                <option value="revision">Manzil</option>
              </select>
            </label>
            <label>
              <span className="sr-only">Status</span>
              <select className="approved-input" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}>
                <option value="all">All status</option>
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </label>
            <button
              type="button"
              className="approved-filter-clear"
              onClick={() => {
                setSearchQuery('');
                setDateFrom('');
                setDateTo('');
                setStudentFilter('all');
                setSectionFilter('all');
                setStatusFilter('all');
              }}
              disabled={!searchQuery && !filterCount}
            >
              Clear
            </button>
          </div>
        </div>

        <div className="approved-session-table-head">
          <span>Date</span>
          <span>{activeTab === 'listening' ? 'Contact' : 'Listener'}</span>
          <span>Portion</span>
          <span>Section</span>
          <span>Performance</span>
          <span>Mistakes</span>
          <span>Note</span>
          <span>Status</span>
          <span aria-hidden="true" />
        </div>

        <div className="approved-session-table-body">
          {history.length > 0 ? history.map((session, index) => {
            const contactNames = sessionName(session);
            const initials = session.students?.length
              ? session.students.map((student) => `${student.first_name[0] || ''}${student.last_name[0] || ''}`).join('')
              : contactNames.split(/\s+/).map((part) => part[0]).slice(0, 2).join('');
            const primaryAssignment = session.assignments[0];
            const additionalAssignments = Math.max(0, session.assignments.length - 1);
            const sections = [...new Set(session.assignments.map((assignment) => assignment.type))];
            const performance = session.students?.find((student) => student.performance)?.performance || session.performance || 'Not rated';
            const mistakeCount = getSessionMistakeCount(session);
            const editNote = () => {
              setNotesClassId(session.id);
              setNotesText(session.notes || '');
              setShowNotesModal(true);
            };
            const expanded = expandedSession === session.id;
            const toggleDetails = (event: React.MouseEvent) => {
              event.stopPropagation();
              setExpandedSession(expanded ? null : session.id);
            };
            const moreButton = (
                    <button type="button" className="history-more" aria-label={`Details for ${contactNames}, ${session.date}`}
                      aria-expanded={expanded} aria-controls={`summary-${session.id}`}
                      onClick={toggleDetails}>•••</button>
            );
            const summary = (
                    <div className="history-details" id={`summary-${session.id}`} hidden={!expanded}>
                      <strong>{contactNames}</strong>
                      <p>{session.is_published ? 'Published' : 'Draft'} · {performance}</p>
                      {session.assignments.map(a => <p key={a.id}>{a.type === 'revision' ? 'Manzil' : a.type} · {formatPortionLabel(a)}</p>)}
                      {session.notes && <p>{session.notes}</p>}
                      {activeTab === 'listening' && !isTourActive && <div className="history-actions"><button type="button" onClick={editNote}>{session.notes ? 'Edit note' : 'Add note'}</button>
                        <button type="button" className="history-delete" onClick={() => setDeleteTarget(session)}>Delete session</button>
                      </div>}
                    </div>
            );
            if (compactHistory) {
              const date = new Date(`${session.date}T00:00:00`);
              const section = primaryAssignment?.type;
              const label = section === 'revision' ? 'Manzil' : section === 'hifz' ? 'Hifz' : section === 'sabqi' ? 'Sabqi' : section;
              const portion = primaryAssignment ? `${label} · ${formatPortionLabel(primaryAssignment)}` : 'No portion';
              return (
                <Fragment key={session.id}>
                  {history[index - 1]?.date !== session.date && (
                    <h3 className="history-day" id={`day-${session.date}`}>
                      <time dateTime={session.date}>{dayHeading(date)}</time>
                    </h3>
                  )}
                  <div className="history-entry">
                    <button type="button" className="history-open" aria-describedby={`day-${session.date}`} onClick={() => navigate(`/sessions/${session.id}`)}>
                      <span aria-hidden="true" className="history-initials" data-tone={personTone(contactNames)}>{initials.slice(0, 2) || 'QT'}</span>
                      <span className="history-name">{contactNames}</span>
                      <span className="history-portion" data-section={section}><span>{portion}</span>{additionalAssignments > 0 && ` +${additionalAssignments}`}</span>
                      <span className="history-count"><span className="block">{sessionTime(session)}{session.ended_at && " · Ended"}</span>{mistakeCount} {mistakeCount === 1 ? 'mistake' : 'mistakes'}</span>
                    </button>
                    {moreButton}
                    {summary}
                  </div>
                </Fragment>
              );
            }

            return (
              <Fragment key={session.id}>
              <div
                className="approved-session-row"
                role="link"
                tabIndex={0}
                aria-label={`Open ${contactNames} session from ${session.date}`}
                onClick={() => navigate(`/sessions/${session.id}`)}
                onKeyDown={(event) => {
                  if (event.target !== event.currentTarget) return;
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    navigate(`/sessions/${session.id}`);
                  }
                }}
              >
                <span data-label="Date">
                  <strong>{new Date(`${session.date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</strong>
                  <small>{sessionTime(session)}{session.ended_at && " · Ended"}</small>
                </span>
                <span className="approved-session-contact" data-label={activeTab === 'listening' ? 'Reciter' : 'Listener'}>
                  <span data-tone={personTone(contactNames)} className="approved-avatar !h-8 !w-8 !text-[10px]">{initials.slice(0, 2) || 'QT'}</span>
                  <strong title={contactNames}>{contactNames}</strong>
                </span>
                <span data-label="Portion">
                  <strong>{primaryAssignment ? formatPortionLabel(primaryAssignment) : 'No portion'}</strong>
                  {additionalAssignments > 0 && <button type="button" className="history-portions" aria-expanded={expanded} aria-controls={`summary-${session.id}`} onClick={toggleDetails}>+{additionalAssignments} more {expanded ? '▴' : '▾'}</button>}
                </span>
                <span className="approved-session-sections" data-label="Section">
                  {sections.length > 0 ? sections.map((section) => (
                    <span key={section} className={`section-${section}`}>{section === 'revision' ? 'Manzil' : section}</span>
                  )) : <small>None</small>}
                </span>
                <span data-label="Performance"><span className="approved-performance-badge">{performance}</span></span>
                <span data-label="Mistakes"><strong>{mistakeCount}</strong><span className="session-mistakes-label">{mistakeCount === 1 ? 'mistake' : 'mistakes'}</span></span>
                <span data-label="Note">
                  {activeTab === 'listening' ? (
                    <button
                      type="button"
                      className="approved-note-button"
                      onClick={(event) => {
                        event.stopPropagation();
                        editNote();
                      }}
                      title={session.notes || 'Add session note'}
                    >
                      {session.notes || 'Add note'}
                    </button>
                  ) : (
                    <span className="approved-note-button" title={session.notes || 'No note'}>
                      {session.notes || 'No note'}
                    </span>
                  )}
                </span>
                <span data-label="Status"><span className={`approved-status-badge ${session.is_published ? 'published' : 'draft'}`}>{session.is_published ? 'Published' : 'Draft'}</span></span>
                <span className="approved-session-open-cell">
                  {moreButton}
                </span>
              </div>
              {summary}
              </Fragment>
            );
          }) : (
            <div className="approved-empty-state">
              <strong className="text-[var(--text-primary)]">No sessions match these filters.</strong>
              <span className="mt-1">{activeTab === 'listening' ? 'Adjust the filters or create a listening session.' : 'Adjust the filters; sessions where you recite will appear here.'}</span>
            </div>
          )}
        </div>

        <footer className="approved-session-table-footer">
          <span>Showing {filteredSessions.length} of {activeSessions.length} sessions</span>
          <span>{activeTab === 'listening' ? 'Sessions where you listen' : 'Sessions where you recite'}</span>
        </footer>
      </section>

      {/* New session modal */}
      {showNewClassModal && (
        <div className="new-session-backdrop">
          <div className="new-session-dialog">
            {/* Modal Header */}
            <div className="new-session-dialog-header">
              <div>
                <span className="new-session-dialog-eyebrow">CREATE LISTENING SESSION</span>
                <h2>{modalStep === 1 ? 'Choose your reciters' : 'Build the recitation plan'}</h2>
                <p>{modalStep === 1 ? 'Select who will recite and set the session date.' : 'Choose only the Hifz, Sabqi, and Manzil ranges needed today.'}</p>
              </div>
              <div className="new-session-dialog-header-actions">
                <div className="new-session-step-track" aria-label={`Step ${modalStep} of 2`}>
                  <span className="complete">1</span><i /><span className={modalStep === 2 ? 'complete' : ''}>2</span>
                </div>
                <button onClick={resetModal} className="new-session-close" aria-label="Close new session dialog">
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div ref={modalBodyRef} className="new-session-dialog-body">
              {modalStep === 1 ? (
                /* Step 1: Select reciters */
                <div className="new-session-reciter-step">
                  {/* Date Picker */}
                  <div data-tour="class-date" className="new-session-date-card">
                    <label className={`block text-sm font-medium mb-1.5 ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                      Session Date
                    </label>
                    <input
                      type="date"
                      value={classDate}
                      onChange={(e) => setClassDate(e.target.value)}
                      className={`w-full px-3 py-2.5 rounded-xl border focus:outline-none focus:ring-2 focus:ring-cyan-500 ${darkMode ? 'border-slate-600 bg-slate-700 text-slate-200' : 'border-slate-300 bg-white text-slate-700'}`}
                    />
                    <p className={`text-xs mt-1 ${darkMode ? 'text-slate-500' : 'text-slate-400'}`}>
                      {(() => {
                        const [y, m, d] = classDate.split('-').map(Number);
                        const dateObj = new Date(y, m - 1, d);
                        const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
                        return dayNames[dateObj.getDay()];
                      })()}
                    </p>
                  </div>

                  {/* Student Selection */}
                  <div data-tour="student-selector" className="new-session-reciter-picker">
                  <div className="new-session-reciter-picker-title">
                    <span>RECITERS</span>
                    <strong>Select one or more people</strong>
                  </div>
                  {students.length === 0 ? (
                    <div className={`p-6 rounded-xl text-center ${darkMode ? 'bg-slate-700/30' : 'bg-slate-50'}`}>
                      <p className={darkMode ? 'text-slate-400' : 'text-slate-500'}>No reciters added yet</p>
                      <p className={`text-sm mt-1 ${darkMode ? 'text-slate-500' : 'text-slate-400'}`}>Add contacts from the Dashboard first</p>
                    </div>
                  ) : (
                    <div className="new-session-reciter-grid">
                      {students.map((student) => {
                        const isSelected = selectedStudents.includes(student.id);
                        return (
                          <button
                            key={student.id}
                            type="button"
                            onClick={() => toggleStudent(student.id)}
                            className={`new-session-reciter-card ${isSelected ? 'selected' : ''}`}
                          >
                            <div className="new-session-reciter-check">
                              {isSelected && (
                                <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                </svg>
                              )}
                            </div>
                            <div className="new-session-reciter-avatar">
                              {student.first_name[0]}{student.last_name[0]}
                            </div>
                            <span>{student.first_name} {student.last_name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  </div>
                </div>
              ) : (
                /* Step 2: Configure Portions */
                <div className="space-y-4">
                  <div className="new-session-plan-summary">
                    <span>RECITATION PLAN FOR</span>
                    <strong>{selectedStudentNames}</strong>
                    <small>{new Date(`${classDate}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</small>
                  </div>

                  {/* Portion Mode Toggle - only show if multiple students selected */}
                  {selectedStudents.length > 1 && (
                    <div className="new-session-assignment-mode">
                      <div><span>ASSIGNMENT METHOD</span><strong>How should portions be shared?</strong></div>
                      <div className="new-session-mode-segment">
                        <button
                          type="button"
                          onClick={() => setPortionMode('same')}
                          className={portionMode === 'same' ? 'active' : ''}
                        >
                          Same for all reciters
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPortionMode('per-student');
                            initPerStudentConfigs();
                          }}
                          className={portionMode === 'per-student' ? 'active' : ''}
                        >
                          Different per reciter
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Per-student tabs - show when in per-student mode (not for tests) */}
                  {portionMode === 'per-student' && selectedStudents.length > 1 && (
                    <div className="new-session-student-tabs">
                      {selectedStudents.map(studentId => {
                        const student = students.find(s => s.id === studentId);
                        if (!student) return null;
                        const isActive = activeStudentId === studentId;
                        const studentConfig = perStudentConfigs[studentId];
                        const hasPortions = studentConfig && (studentConfig.hifz.enabled || studentConfig.sabqi.enabled || studentConfig.revision.enabled);

                        return (
                          <button
                            key={studentId}
                            type="button"
                            onClick={() => setActiveStudentId(studentId)}
                            className={isActive ? 'active' : ''}
                          >
                            <div className="new-session-student-tab-avatar">
                              {student.first_name[0]}
                            </div>
                            {student.first_name}
                            {hasPortions && (
                              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                              </svg>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="new-session-plan-instruction">
                    <span>PORTION ASSIGNMENTS</span>
                    <strong>{portionMode === 'per-student' && selectedStudents.length > 1
                      ? `Configure ${students.find(s => s.id === activeStudentId)?.first_name || 'reciter'}’s ranges`
                      : 'Choose today’s portions'}</strong>
                    <small>Include only the sections you need.</small>
                  </div>

                  <div className="new-session-portion-stack">
                    {portionMode === 'same' ? (
                      <>
                        <PortionSelector prior={prior}
                          label="Hifz (New Memorization)"
                          description="New verses to memorize"
                          borderColor="border-blue-500 bg-blue-500/5"
                          toggleColor="bg-blue-500"
                          config={hifzConfig}
                          setConfig={setHifzConfig}
                          darkMode={darkMode}
                          surahList={surahList}
                          modalBodyRef={modalBodyRef}
                        />
                        <PortionSelector prior={prior}
                          label="Sabqi (Recent)"
                          description="Recently memorized, needs reinforcement"
                          borderColor="border-blue-500 bg-blue-500/5"
                          toggleColor="bg-blue-500"
                          config={sabqiConfig}
                          setConfig={setSabqiConfig}
                          darkMode={darkMode}
                          surahList={surahList}
                          modalBodyRef={modalBodyRef}
                        />
                        <PortionSelector prior={prior}
                          label="Revision (Manzil)"
                          description="Long-term revision"
                          borderColor="border-purple-500 bg-purple-500/5"
                          toggleColor="bg-purple-500"
                          config={revisionConfig}
                          setConfig={setRevisionConfig}
                          darkMode={darkMode}
                          surahList={surahList}
                          modalBodyRef={modalBodyRef}
                        />
                      </>
                    ) : (
                      <>
                        <PortionSelector prior={prior}
                          label="Hifz (New Memorization)"
                          description="New verses to memorize"
                          borderColor="border-blue-500 bg-blue-500/5"
                          toggleColor="bg-blue-500"
                          config={getActiveStudentConfig().hifz}
                          setConfig={(c) => updateActiveStudentConfig('hifz', c)}
                          darkMode={darkMode}
                          surahList={surahList}
                          modalBodyRef={modalBodyRef}
                        />
                        <PortionSelector prior={prior}
                          label="Sabqi (Recent)"
                          description="Recently memorized, needs reinforcement"
                          borderColor="border-blue-500 bg-blue-500/5"
                          toggleColor="bg-blue-500"
                          config={getActiveStudentConfig().sabqi}
                          setConfig={(c) => updateActiveStudentConfig('sabqi', c)}
                          darkMode={darkMode}
                          surahList={surahList}
                          modalBodyRef={modalBodyRef}
                        />
                        <PortionSelector prior={prior}
                          label="Revision (Manzil)"
                          description="Long-term revision"
                          borderColor="border-purple-500 bg-purple-500/5"
                          toggleColor="bg-purple-500"
                          config={getActiveStudentConfig().revision}
                          setConfig={(c) => updateActiveStudentConfig('revision', c)}
                          darkMode={darkMode}
                          surahList={surahList}
                          modalBodyRef={modalBodyRef}
                        />
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="new-session-dialog-footer">
              {modalStep === 1 ? (
                <>
                  <button
                    onClick={resetModal}
                    className={`flex-1 px-4 py-2.5 rounded-xl font-medium transition-colors ${darkMode ? 'bg-slate-700 hover:bg-slate-600 text-slate-200' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'}`}
                  >
                    Cancel
                  </button>
                  <button
                    data-tour="next-portions-btn"
                    disabled={selectedStudents.length === 0 && !isTourActive}
                    onClick={() => setModalStep(2)}
                    className="new-session-primary-action"
                  >
                    {'Next: Choose Portions'}
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => setModalStep(1)}
                    className={`flex-1 px-4 py-2.5 rounded-xl font-medium transition-colors ${darkMode ? 'bg-slate-700 hover:bg-slate-600 text-slate-200' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'}`}
                  >
                    Back
                  </button>
                  <button
                    data-tour="create-class-btn"
                    onClick={handleCreateClass}
                    disabled={creating}
                    className="new-session-primary-action"
                  >
                    {creating ? (
                      <>
                        <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                        Creating...
                      </>
                    ) : (
                      'Start Session'
                    )}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Notes Modal */}
      {showNotesModal && (
        <div className="new-session-backdrop">
          <div className="session-notes-dialog">
            <header>
              <div><span className="approved-eyebrow">SESSION FOLLOW-UP</span><h2>Listener notes</h2><p>Keep observations and review instructions attached to this session.</p></div>
              <button
                onClick={() => {
                  setShowNotesModal(false);
                  setNotesClassId(null);
                }}
                aria-label="Close notes"
              >
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </header>

            <div className="session-notes-body">
              <label htmlFor="session-notes-text">Notes</label>
              <textarea id="session-notes-text" value={notesText} onChange={(e) => setNotesText(e.target.value)} placeholder="Add observations, feedback, or reminders for this session…" rows={6} />
              <small>These notes appear in Sessions and the teaching Overview.</small>
            </div>

            <footer>
              <button
                onClick={() => {
                  setShowNotesModal(false);
                  setNotesClassId(null);
                }}
                className="approved-secondary-button"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  if (!notesClassId) return;
                  setNotesSaving(true);
                  try {
                    await updateClassNotes(notesClassId, notesText || null);
                    const updated = await getClasses();
                    setClasses(updated);
                    setShowNotesModal(false);
                    setNotesClassId(null);
                  } catch (err) {
                    console.error('Failed to save notes:', err);
                  } finally {
                    setNotesSaving(false);
                  }
                }}
                disabled={notesSaving}
                className="approved-primary-button"
              >
                {notesSaving ? (
                  <>
                    <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Saving...
                  </>
                ) : (
                  'Save Notes'
                )}
              </button>
            </footer>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!deleteTarget || deleteError}
        title={deleteError ? 'Deletion not confirmed' : 'Delete session?'}
        message={deleteTarget ? `${sessionName(deleteTarget)} · ${deleteTarget.date}. This permanently removes the whole session, its portions, notes and associated mistake entries for all reciters. This cannot be undone.` : 'Refresh to check the session before trying again.'}
        busy={deleting}
        showCancel={!deleteError}
        confirmLabel={deleteError ? 'Close' : 'Delete session'}
        onCancel={() => { if (!deleting) { setDeleteTarget(null); setDeleteError(false); } }}
        onConfirm={deleteError ? () => setDeleteError(false) : confirmDelete}
      />
      <ConfirmDialog
        open={Boolean(createError)}
        eyebrow="Session not created"
        title="Check the session details"
        message={createError || ''}
        confirmLabel="Close"
        showCancel={false}
        tone="primary"
        onCancel={() => setCreateError(null)}
        onConfirm={() => setCreateError(null)}
      />

    </div>
  );
}
