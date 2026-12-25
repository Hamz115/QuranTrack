import { useEffect, useRef, type MouseEvent } from 'react';
import { Link, matchPath, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTour } from '../contexts/TourContext';
import PwaInstallButton from './PwaInstallButton';
import './Layout.css';

const paths = {
  home: 'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',
  sessions: 'M6 4h13a1 1 0 0 1 1 1v15H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM4 18a2 2 0 0 1 2-2h14M9 4v12m4-8h3m-3 3h2',
  contacts: 'M13.5 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM2 21a7.5 7 0 0 1 15 0M17 4.5a4 4 0 0 1 0 7.2M19 15a6 6 0 0 1 3 5',
  reports: 'M4 19V9m8 10V4m8 15v-6',
  reader: 'M12 6.5Q7.5 3 2 5v14q5.5-2 10 1.5 4.5-3.5 10-1.5V5q-5.5-2-10 1.5Zm0 0v14',
  mistakes: 'M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1ZM12 7v3m0 3h.01',
  tutorial: 'M2 9 12 4l10 5-10 5L2 9Zm4 2v5q6 5 12 0v-5m4-2v7',
  settings: 'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  close: 'M6 6l12 12M18 6 6 18',
  logout: 'M11 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h6m-2-8h12m-5-5 5 5-5 5',
};

function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={name === 'more' ? 3.4 : 1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}

const primary = [
  { to: '/', label: 'Home', icon: 'home' },
  { to: '/sessions', label: 'Sessions', icon: 'sessions' },
  { to: '/contacts', label: 'Contacts', icon: 'contacts' },
  { to: '/reports', label: 'Reports', icon: 'reports' },
] as const;

const study = [
  { to: '/reader', label: 'Quran Reader', icon: 'reader' },
  { to: '/mistakes', label: 'Mistakes', icon: 'mistakes' },
] as const;

const settings = { to: '/settings', label: 'Settings', icon: 'settings' } as const;
const classroomRoutes = ['/sessions/:id', '/classes/:id', '/teacher/classes/:id', '/student/classes/:id'];

function BookMark() {
  return (
          <img src="/icons/qurantrack-192.png" alt="" width="42" height="42" className="rounded-xl" />
  );
}

export default function Layout() {
  const { pathname, key } = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { startTour } = useTour();
  const menu = useRef<HTMLDialogElement>(null);
  const inSession = classroomRoutes.some(route => matchPath(route, pathname));
  const current = inSession ? '/sessions' : pathname.replace(/\/+$/, '') || '/';
  const initials = `${user?.first_name?.[0] || ''}${user?.last_name?.[0] || ''}` || 'QT';
  const name = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || 'QuranTrack User';

  const topBar = useRef<HTMLElement>(null);
  const compactTitle = current === '/' ? `Assalamu alaikum, ${user?.first_name || 'welcome back'}`
    : [...primary, ...study, settings].find(item => item.to === current)?.label || 'QuranTrack';

  useEffect(() => {
    const bar = topBar.current;
    if (!bar) return;
    const update = () => bar.classList.toggle('is-scrolled', window.scrollY > 42);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [key]);

  // Browser history and redirects can also leave the current screen.
  useEffect(() => { menu.current?.close(); }, [key]);

  function openMenu(event: MouseEvent<HTMLButtonElement>) {
    event.currentTarget.focus({ preventScroll: true });
    menu.current?.showModal();
  }

  function followLink(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    menu.current?.close();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function navLink(item: typeof primary[number] | typeof study[number] | typeof settings) {
    return (
      <Link key={item.to} to={item.to} onClick={followLink} className="qt-nav-item"
        aria-current={current === item.to ? 'page' : undefined}>
        <Icon name={item.icon} />
        <span>{item.label}</span>
      </Link>
    );
  }

  const tutorial = (
    <button type="button" className="qt-nav-item" onClick={() => {
      menu.current?.close();
      startTour();
    }}>
      <Icon name="tutorial" /> Tutorial
    </button>
  );

  function identity(subtitle: string) {
    return (
      <>
        <span className="qt-nav-avatar" aria-hidden="true">{initials}</span>
        <span className="qt-nav-identity">
          <strong>{name}</strong>
          <span>{subtitle}</span>
        </span>
      </>
    );
  }

  return (
    <div className="desktop-app-shell qt-shell">
      <aside className="qt-rail" aria-label="QuranTrack">
        <Link to="/" className="qt-brand" onClick={followLink} aria-label="QuranTrack home">
          <BookMark />
          <span>Quran<span>Track</span></span>
        </Link>
        <nav aria-label="Primary navigation">
          {primary.map(navLink)}
          <div className="qt-rail-rule" />
          {study.map(navLink)}
        </nav>
        <div className="qt-rail-art" aria-hidden="true">
          <svg viewBox="-100 -100 200 200" fill="none" stroke="currentColor" strokeWidth=".65">
            {Array.from({ length: 12 }, (_, i) => (
              <path key={i} transform={`rotate(${30 * i})`} d="M0 0 28-52 0-96-28-52ZM0-20 18-50 0-76-18-50Z" />
            ))}
          </svg>
        </div>
        <div className="qt-rail-tools">
          {tutorial}
          {navLink(settings)}
          <PwaInstallButton />
        </div>
        <button type="button" className="qt-account-button" aria-haspopup="dialog" aria-label={`Account for ${name}`} onClick={openMenu}>
          {identity('My account')}
          <Icon name="more" />
        </button>
      </aside>

      <div className="desktop-app-body">
        {!inSession && (
          <header ref={topBar} className="qt-topbar">
            <BookMark />
            <div className="qt-topbar-title" aria-hidden="true">
              <span>QuranTrack</span>
              <span>{compactTitle}</span>
            </div>
            <button type="button" aria-label={`Account for ${name}`} aria-haspopup="dialog" onClick={openMenu}>
              <span className="qt-nav-avatar">{initials}</span>
            </button>
          </header>
        )}
        <main className="desktop-main-content">
          <Outlet />
        </main>
        {!inSession && (
          <nav className="qt-tabs" aria-label="Primary navigation">
            {primary.map(navLink)}
            <button type="button" className="qt-nav-item" aria-haspopup="dialog" onClick={openMenu}
              data-current={!primary.some(item => item.to === current)}>
              <Icon name="more" />
              <span>More</span>
            </button>
          </nav>
        )}
      </div>

      <dialog ref={menu} className="qt-menu" aria-label="Account and navigation"
        onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        <div className="qt-menu-panel">
          <header>
            {identity(user?.email || 'My account')}
            <button type="button" aria-label="Close menu" onClick={() => menu.current?.close()}>
              <Icon name="close" />
            </button>
          </header>
          <div className="qt-menu-mobile">
            {study.map(navLink)}
            {tutorial}
            <PwaInstallButton />
          </div>
          {navLink(settings)}
          <button type="button" className="qt-nav-item qt-sign-out" onClick={async () => {
            menu.current?.close();
            await logout();
            navigate('/login');
          }}>
            <Icon name="logout" /> Sign out
          </button>
        </div>
      </dialog>
    </div>
  );
}
