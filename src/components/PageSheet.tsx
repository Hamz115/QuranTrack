import { useLayoutEffect, type ReactNode } from 'react';

// Keep a sheet and its decoded QPC face mounted together, including when
// a neighbouring page becomes the active page at the end of a drag.
export default function PageSheet({ font, fontSize, offset, padding, footer, children }: {
  font: FontFace;
  fontSize: string | number;
  offset: number;
  padding: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  useLayoutEffect(() => {
    document.fonts.add(font);
    return () => { document.fonts.delete(font); };
  }, [font]);

  return (
    <div
      className={`absolute inset-0 overflow-hidden ${footer ? 'mushaf-paper' : ''}`}
      inert={offset !== 0}
      aria-hidden={offset !== 0}
      style={{
        padding,
        backgroundColor: footer ? undefined : '#FEF9E7',
        transform: offset ? `translateX(${offset * 100}%)` : undefined,
        zIndex: offset ? 0 : 1,
        boxShadow: offset ? undefined : '0 0 18px #392a1640',
      }}
    >
      <div
        className="h-full flex flex-col justify-between"
        dir="rtl"
        style={{ fontFamily: `'${font.family}', 'Amiri Quran', serif`, fontSize }}
      >
        {children}
      </div>
      {footer}
    </div>
  );
}
