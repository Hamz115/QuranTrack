export default function MushafFooter({ page, portion }: {
  page: number;
  portion?: { minPage: number; maxPage: number };
}) {
  return (
    <div className="mushaf-folio" dir="ltr">
      {portion && page >= portion.minPage && page <= portion.maxPage && (
        <span>Portion {page - portion.minPage + 1} / {portion.maxPage - portion.minPage + 1}</span>
      )}
      <span aria-label={`Mushaf page ${page}`}>{page}</span>
    </div>
  );
}
