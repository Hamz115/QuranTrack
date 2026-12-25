import { useEffect, useRef, useState } from 'react';
import { getQuranPage, type QuranPageData } from '../api';

type Sheet = { data: QuranPageData; font: FontFace };

async function loadSheet(page: number): Promise<Sheet> {
  const file = String(page).padStart(3, '0');
  const face = new FontFace(`QPC-Page-${page}`, `url('/fonts/qpc/QCF_P${file}.woff2') format('woff2')`);
  const [data, font] = await Promise.all([getQuranPage(page), face.load()]);
  if (data.page_number !== page) throw new Error('Unexpected Quran page');
  return { data, font };
}

// The current sheet and the two reachable neighbours share the same loader.
// A page only becomes available after its own font has finished decoding.
export function useClassroomPages(page: number, min: number, max: number, swipeable: boolean) {
  const cache = useRef(new Map<number, Promise<Sheet>>());
  const [sheets, setSheets] = useState(new Map<number, Sheet>());
  const [failure, setFailure] = useState<{ page: number; message: string }>();
  const first = Math.max(min, swipeable ? page - 1 : page);
  const last = Math.min(max, swipeable ? page + 1 : page);

  useEffect(() => {
    if (page < min || page > max) return;
    const requests = cache.current;
    let disposed = false;
    for (const n of requests.keys()) {
      if (n < first || n > last) requests.delete(n);
    }
    for (const n of [page, page + 1, page - 1]) {
      if (n < first || n > last) continue;
      const request = requests.get(n) ?? loadSheet(n);
      requests.set(n, request);
      request.then(sheet => {
        if (disposed) return;
        setSheets(previous => {
          if (previous.get(n) === sheet && [...previous.keys()].every(key => key >= first && key <= last)) {
            return previous;
          }
          const next = new Map(previous);
          for (const number of next.keys()) {
            if (number < first || number > last) next.delete(number);
          }
          next.set(n, sheet);
          return next;
        });
      }).catch(error => {
        if (disposed) return;
        requests.delete(n);
        if (n === page) setFailure({ page, message: error instanceof Error ? error.message : 'Failed to load page' });
      });
    }
    return () => { disposed = true; };
  }, [page, min, max, first, last]);

  const current = page >= min && page <= max ? sheets.get(page) : undefined;
  return {
    current,
    next: current && page < last ? sheets.get(page + 1) : undefined,
    previous: current && page > first ? sheets.get(page - 1) : undefined,
    error: !current && failure?.page === page ? failure.message : null,
  };
}
