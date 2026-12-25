import { useTour } from '../contexts/TourContext';
import { useRef, useState } from 'react';
import { getPageNumber, getPageRange, TOTAL_PAGES } from '../data/quranPages';
import { JUZ_BOUNDARIES } from '../lib/quran-utils';
import './PortionPicker.css';

type Mode = 'page' | 'surah' | 'juz';
type Range = { startSurah: number; endSurah: number; startAyah: string; endAyah: string };
type Surah = { number: number; englishName: string; numberOfAyahs: number };
type Props = {
  value: Range; surahs: Surah[]; mode?: Mode;
  onChange: (next: Range & { mode: Mode }) => void;
};

function SurahField({ start, value, options, choose }: {
  start: boolean; value: number; options: Surah[]; choose: (n: number) => void;
}) {
  const { isActive } = useTour();
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const label = start ? 'From Surah' : 'To Surah';
  const clean = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g,'').replace(/([aeiou])\1/g,'$1');
  const matches = options.filter(s => String(s.number).startsWith(query.trim()) || clean(s.englishName).includes(clean(query)));
  const current = options.find(s => s.number === value);
  // The guided tour listens for a native select change, not the opening tap.
  if (isActive) return <label>{label}<select data-tour={start ? 'from-surah-selector' : undefined} value={value}
    onChange={e => choose(Number(e.target.value))}>
    {options.map(s => <option key={s.number} value={s.number}>{s.number}. {s.englishName}</option>)}
  </select></label>;
  return <div>{label}
    <button type="button" className="pp-choose" aria-haspopup="dialog" aria-label={`${label}: ${value}. ${current?.englishName ?? ''}`}
      onClick={() => { dialog.current?.showModal(); search.current?.focus(); }}>
      <span>{value}. {current?.englishName}</span><span aria-hidden="true">⌄</span>
    </button>
    <dialog className="pp-search" ref={dialog} aria-label={label} onClose={() => { setQuery(''); dialog.current?.querySelector('.pp-list')?.scrollTo(0,0); }}
      onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
      <div>
        <header>{label}<button type="button" aria-label="Close surah search" onClick={() => dialog.current?.close()}>×</button></header>
        <input ref={search} type="search" placeholder="Search by name or number" aria-label="Search by name or number" value={query}
          onChange={e => { setQuery(e.target.value); e.target.nextElementSibling?.scrollTo(0,0); }} />
        <div className="pp-list">
          {!matches.length && <p>No matching surahs</p>}
          {matches.map(s => <button type="button" key={s.number} aria-pressed={s.number === value}
            onClick={() => { dialog.current?.close(); choose(s.number); }}>
            <b>{s.number}</b>{s.englishName}<small>{s.numberOfAyahs} ayahs</small>
          </button>)}
        </div>
      </div>
    </dialog>
  </div>;
}

function NumberField({ label, value, min, max, onChange, placeholder, stepper = false }: {
  label: string; value: string; min: number; max: number; placeholder?: string;
  onChange: (v: string) => void; stepper?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = (raw: string) => onChange(!raw && !stepper ? '' : String(Math.min(max, Math.max(min, Number(raw)))));
  return <div className="pp-number">
    {stepper && <button type="button" disabled={Number(value) <= min} aria-label={`Decrease ${label}`} onClick={() => commit(String(Number(value)-1))}>−</button>}
    <input type="text" inputMode="numeric" aria-label={label} placeholder={placeholder} maxLength={3}
      value={draft ?? value} onFocus={e => e.target.select()}
      onChange={e => {
        const raw = e.target.value.replace(/\D/g, '');
        setDraft(raw);
        if ((!raw && !stepper) || (Number(raw) >= min && Number(raw) <= max)) commit(raw);
      }}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      onBlur={() => { if (draft !== null) commit(draft); setDraft(null); }} />
    {stepper && <button type="button" disabled={Number(value) >= max} aria-label={`Increase ${label}`} onClick={() => commit(String(Number(value)+1))}>+</button>}
  </div>;
}

export default function PortionPicker({ value, surahs, onChange, mode: controlled }: Props) {
  const [localMode, setLocalMode] = useState<Mode>('surah');
  const mode = controlled ?? localMode;
  const { startSurah: a, endSurah: b, startAyah, endAyah } = value;
  const info = (n: number) => surahs.find(s => s.number === n);
  const name = (n: number) => info(n)?.englishName || `Surah ${n}`;
  const first = Number(startAyah) || 1;
  const last = Number(endAyah) || info(b)?.numberOfAyahs;
  const from = getPageNumber(a, first);
  const to = getPageNumber(b, last ?? 999);
  const juz = JUZ_BOUNDARIES.find(j => a < j.endSurah || (a === j.endSurah && first <= j.endAyah)) ?? JUZ_BOUNDARIES[29];
  const apply = (next: Mode, range: Range) => {
    setLocalMode(next);
    onChange({ ...range, mode: next });
  };
  const pages = (start: number, end: number) => {
    const left = getPageRange(start), right = getPageRange(end);
    apply('page', { startSurah: left.startSurah, startAyah: String(left.startAyah),
      endSurah: right.endSurah, endAyah: right.endAyah === 999 ? '' : String(right.endAyah) });
  };
  const selectJuz = (j: typeof juz) => apply('juz', { startSurah: j.startSurah, endSurah: j.endSurah,
    startAyah: String(j.startAyah), endAyah: String(j.endAyah) });
  const summary = a !== b ? `${name(a)} ${first} → ${name(b)} ${last ?? 'end'}` :
    first === 1 && (!endAyah || last === info(b)?.numberOfAyahs) ? `${name(a)} · Full surah` :
    `${name(a)} · ${first === last ? `Ayah ${first}` : `Ayahs ${first}–${last ?? 'end'}`}`;
  return <div className="pp">
    <div className="pp-tabs" data-tour="portion-mode" role="group" aria-label="Select portion by">
      {(['page','surah','juz'] as const).map((m,i) => <button key={m} type="button" data-tour={m === 'surah' ? 'mode-by-surah' : undefined}
        aria-pressed={mode === m} onClick={() => {
          if (mode === m) return;
          if (m === 'page') pages(from, to);
          else if (m === 'juz') selectJuz(juz);
          else apply(m, value);
        }}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d={['M5 3h10l4 4v14H5z M14 3v6h5 M9 13h6 M9 17h4','M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14','M6 3h12v18l-6-4-6 4z M10 8h4'][i]}/></svg>
        {['By Page','By Surah','By Juz'][i]}</button>)}
    </div>
    {mode === 'page' && <div className="pp-pair">
      <div>From page<NumberField label="start page" stepper value={String(from)} min={1} max={TOTAL_PAGES}
        onChange={v => pages(+v, from === to ? +v : Math.max(+v,to))} /></div>
      <div>To page<NumberField label="end page" stepper value={String(to)} min={from} max={TOTAL_PAGES}
        onChange={v => pages(from,+v)} /></div>
    </div>}
    {mode === 'surah' && <div className="pp-range" data-tour="surah-selector">
      <div className="pp-surahs">{[true,false].map(start => <SurahField key={String(start)} start={start} value={start ? a : b}
        options={surahs.filter(s => start || s.number >= a)} choose={n => {
          if (n === (start ? a : b)) return;
          if (start) {
            const keepEnd = a !== b && n <= b;
            apply(mode, { startSurah:n, endSurah:keepEnd ? b : n, startAyah:'', endAyah:keepEnd ? endAyah : '' });
          }
          else apply(mode, { startSurah:a, endSurah:n, startAyah, endAyah:'' });
        }} />)}</div>
      <div className="pp-ayahs" data-tour="ayah-range">
        <div>From ayah<NumberField label="start ayah" value={startAyah} placeholder="First" min={1} max={info(a)?.numberOfAyahs ?? 286}
          onChange={v => apply(mode,{...value,startAyah:v,endAyah:a===b && endAyah && +v > +endAyah ? v : endAyah})} /></div>
        <div>To ayah<NumberField label="end ayah" value={endAyah} placeholder="Last" min={a===b ? first : 1} max={info(b)?.numberOfAyahs ?? 286}
          onChange={v => apply(mode,{...value,endAyah:v})} /></div>
      </div>
    </div>}
    {mode === 'juz' && <div className="pp-juz">{JUZ_BOUNDARIES.map(j => <button type="button" key={j.juz} aria-label={`Juz ${j.juz}`} aria-pressed={j.juz === juz.juz} onClick={() => selectJuz(j)}>{j.juz}</button>)}</div>}
    <output className="pp-result"><span>{summary}{a !== b && from !== to && <small style={{display:'block', marginTop:3}}>Pages {from}–{to}</small>}</span><b>{mode === 'juz' ? `Juz ${juz.juz}` : from === to ? `Page ${from}` : `${to-from+1} pages`}</b></output>
  </div>;
}
