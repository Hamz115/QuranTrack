import { useRef, useState } from 'react';
import { surahNames } from '../lib/quran-utils';
import { getPageNumber } from '../data/quranPages';

const numbers = Array.from({ length: 114 }, (_, i) => i + 1);
const normal = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\p{M}\s'’ـ-]/gu, '')
  .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 1632));

export default function ReaderSurahPicker({ current, arabic, select }: {
  current: number; arabic: Record<number, string>; select: (n: number) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const q = normal(query);
  const results = numbers.filter(n => !q || String(n) === q || normal(surahNames[n]).includes(q) || normal(arabic[n]).includes(q));
  const choose = (n: number) => {
    dialog.current?.close();
    select(n);
  };
  return <>
    <button type="button" className="surah-switch" aria-label={`Select Surah: ${surahNames[current]}`} aria-haspopup="dialog"
      onClick={() => {
        dialog.current?.showModal();
        dialog.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'center' });
      }}>
      <b>{current}</b><span lang="ar" dir="rtl">{arabic[current]}</span>
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m3 6 5 5 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
    </button>
    <dialog ref={dialog} className="surah-book" aria-labelledby="surah-index-title" onClose={() => setQuery('')}
      onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
      <section>
        <header><h2 id="surah-index-title">Choose a surah</h2><button type="button" aria-label="Close surah picker" onClick={() => dialog.current?.close()}>×</button></header>
        <input type="search" aria-label="Search by name or number" placeholder="Search by name or number" dir="auto" value={query}
          onChange={e => { setQuery(e.target.value); if (e.target.nextElementSibling) e.target.nextElementSibling.scrollTop = 0; }}
          onKeyDown={e => { if (e.key === 'Enter' && results.length === 1) choose(results[0]); }} />
        <div className="surah-list">
          {results.map(n => <button key={n} type="button" aria-current={n === current} onClick={() => choose(n)}>
            <b>{n}</b><span>{surahNames[n]}<small>Page {getPageNumber(n, 1)}</small></span>
            <span lang="ar" dir="rtl">{arabic[n]}</span>
          </button>)}
          {!results.length && <p role="status">No match. Try a name or a number from 1 to 114.</p>}
        </div>
      </section>
    </dialog>
  </>;
}
