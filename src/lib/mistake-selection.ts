// A mistake is identified by its word AND the chosen part of that word.
// Null/undefined mean the whole word; index 0 is the first character.
export type MistakePosition = {
  surah_number: number;
  ayah_number: number;
  word_index: number;
  char_index?: number | null;
};

export function sameMistakePosition(a: MistakePosition, b: MistakePosition): boolean {
  return a.surah_number === b.surah_number &&
    a.ayah_number === b.ayah_number &&
    a.word_index === b.word_index &&
    (a.char_index ?? null) === (b.char_index ?? null);
}

export function showWholeWordHighlight(hasCharacterMistake: boolean, wholeWordLevel: number): boolean {
  // Retain the whole-word record/count, but let a later precise mark take
  // visual precedence instead of painting the entire word over its letters.
  return !hasCharacterMistake && wholeWordLevel > 0;
}
