type Portion = {
  start_surah: number;
  start_ayah?: number;
  end_surah: number;
  end_ayah?: number;
};

// Page boundaries alone are insufficient when a portion starts or ends mid-page.
export function containsAyah(range: Portion | undefined, surah: number, ayah: number): boolean {
  if (!range) return false;
  return (surah > range.start_surah || (surah === range.start_surah && ayah >= (range.start_ayah || 1)))
    && (surah < range.end_surah || (surah === range.end_surah && ayah <= (range.end_ayah || 286)));
}
