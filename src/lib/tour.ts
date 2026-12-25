export interface TourStepDef {
  screen: 'dashboard' | 'sessions' | 'classroom' | 'reader' | 'contacts' | 'mistakes' | 'settings'
  target?: string
  title: string
  description: string
  action?: 'click' | 'change' | 'word' | 'mark' | 'create' | 'save' | 'delete'
  wordIndex?: number
  phoneOnly?: boolean
  overview?: 'classroom' | 'mistakes' | 'reader'
}

// Keep the guide's sheet steps in sync with Classroom, including landscape phones.
export function usesPhoneReader(width: number, height: number) {
  return width <= 760 || (width < 1024 && height <= 500)
}

export const TOUR_STEPS: TourStepDef[] = [
  { screen: 'dashboard', title: 'Welcome to QuranTrack',
    description: 'Practise listening, mark mistakes and explore your journal. You’ll create a session without a reciter and can delete it at the end.' },
  { screen: 'dashboard', target: 'add-student-btn', action: 'click', title: 'Add a reciter',
    description: 'Choose Add Contact to see how to find someone.' },
  { screen: 'dashboard', target: 'close-add-contact-dialog', action: 'click', title: 'Find a contact',
    description: 'You can look up a reciter by email. For now, leave it blank and tap × to close.' },
  { screen: 'dashboard', target: 'start-class-btn', action: 'click', title: 'Start listening',
    description: 'Choose New Session to plan a recitation.' },
  { screen: 'sessions', target: 'class-date', title: 'Session date',
    description: 'Today is selected for you. When logging an earlier session, you can change the date here.' },
  { screen: 'sessions', target: 'student-selector', title: 'Choose reciters',
    description: 'Select contacts here for a real session. For this tour we’ll leave the list empty.' },
  { screen: 'sessions', target: 'next-portions-btn', action: 'click', title: 'Plan the reading',
    description: 'Tap Next: Choose Portions to see the three sections.' },
  { screen: 'sessions', target: 'hifz-section', action: 'click', title: 'Hifz · New memorization',
    description: 'All three sections start off. Tap + beside Hifz to include new material.' },
  { screen: 'sessions', target: 'mode-by-surah', action: 'click', title: 'Choose a range',
    description: 'You can assign pages, surahs or a juz. Tap By Surah for this session.' },
  { screen: 'sessions', target: 'from-surah-selector', action: 'change', title: 'Pick a surah',
    description: 'Choose a different starting surah. Try Al-Ikhlas (112) for a short reading.' },
  { screen: 'sessions', target: 'ayah-range', title: 'Set the ayahs',
    description: 'These fields narrow the reading to specific ayahs. We’ll keep the full surah.' },
  { screen: 'sessions', target: 'sabqi-toggle', title: 'Sabqi · Recent review',
    description: 'Add material learned recently here. Leave this section off for now.' },
  { screen: 'sessions', target: 'manzil-toggle', title: 'Manzil · Revision',
    description: 'Use this for older passages. We’ll keep it off and practise Hifz alone.' },
  { screen: 'sessions', target: 'create-class-btn', action: 'create', title: 'Save a practice session',
    description: 'Start Session saves this session to your account. You can delete it at the end or skip now.' },
  { screen: 'classroom', phoneOnly: true, overview: 'classroom', title: 'Your Classroom',
    description: 'Follow along in the Mushaf. Your assigned passage appears in darker text.' },
  { screen: 'classroom', phoneOnly: true, target: 'open-details', action: 'click', title: 'Open Details',
    description: 'Tap Details at the top to see your session and reading plan.' },
  { screen: 'classroom', phoneOnly: true, target: 'session-date', title: 'Session details',
    description: 'The date appears here. In a shared session you’ll also see the reciter. This practice session has no reciter.' },
  { screen: 'classroom', target: 'section-tabs', title: 'Your reading plan',
    description: 'Only Hifz is included today. When you assign multiple sections, switch between them here.' },
  { screen: 'classroom', phoneOnly: true, target: 'session-pages', title: 'Follow your progress',
    description: 'Check the surah, page and your position in the portion. The arrows turn pages within the assigned range.' },
  { screen: 'classroom', phoneOnly: true, target: 'close-details', action: 'click', title: 'Return to the Mushaf',
    description: 'Tap × to close Details. We’ll mark mistakes on the page.' },
  { screen: 'classroom', target: 'quran-page', title: 'Read along',
    description: 'Your assigned passage is in focus. Tap a word during a session to record a mistake.' },
  { screen: 'classroom', action: 'word', wordIndex: 0, title: 'Try a word',
    description: 'Tap the highlighted word to open the marking options.' },
  { screen: 'classroom', overview: 'mistakes', title: 'Mistake options',
    description: 'Mark the whole word, a single letter or a Harakah. We’ll try each in turn.' },
  { screen: 'classroom', target: 'whole-word-btn', action: 'mark', title: 'Whole word',
    description: 'For a missed or misread word, tap Whole Word. Practice marks stay on this screen.' },
  { screen: 'classroom', action: 'word', wordIndex: 1, title: 'Listen for a letter',
    description: 'Tap the highlighted word to inspect its letters.' },
  { screen: 'classroom', target: 'letter-mistakes', action: 'mark', title: 'Letter mistake',
    description: 'Tap a letter to mark just that sound.' },
  { screen: 'classroom', action: 'word', wordIndex: 2, title: 'Listen for a Harakah',
    description: 'Tap the highlighted word to see its Harakat.' },
  { screen: 'classroom', target: 'haraka-mistakes', action: 'mark', title: 'Harakah mistake',
    description: 'Tap one Harakah in the Harakat row to mark it.' },
  { screen: 'classroom', phoneOnly: true, target: 'open-details', action: 'click', title: 'Review your marks',
    description: 'Tap Details again to see the mistakes you marked, add a note and rate the reading.' },
  { screen: 'classroom', target: 'mistakes-area', title: 'Review the session',
    description: 'Check the mistakes you marked. During a session, tap a marked word again to repeat or correct it.' },
  { screen: 'classroom', target: 'page-all-toggle', action: 'click', title: 'Narrow the list',
    description: 'Switch between Page and All to change which mistakes you see.' },
  { screen: 'classroom', target: 'notes-btn', action: 'click', title: 'Listener notes',
    description: 'Open Notes to leave feedback on a session.' },
  { screen: 'classroom', target: 'notes-textarea', title: 'Write a note',
    description: 'Try a short note, such as “Review tomorrow”. Choose Next when ready.' },
  { screen: 'classroom', target: 'save-notes-btn', action: 'save', title: 'Keep your feedback',
    description: 'Tap Save Notes to store the note with this practice session.' },
  { screen: 'classroom', target: 'performance-dropdown', action: 'change', title: 'Rate the reading',
    description: 'Choose a rating. This practice rating won’t be saved.' },
  { screen: 'reader', overview: 'reader', title: 'Quran Reader',
    description: 'Read at your own pace. Highlights show previous mistakes to revisit.' },
  { screen: 'reader', target: 'reader-page', title: 'Choose a Surah',
    description: 'The Surah button opens a searchable list. Choose a Surah there to jump to its first page.' },
  { screen: 'contacts', target: 'contacts-summary', title: 'Your contacts',
    description: 'See how many people you recite with and how often you meet.' },
  { screen: 'contacts', target: 'contacts-workspace', title: 'Find a reciter',
    description: 'Choose a contact to see shared sessions, start a new one or open a report.' },
  { screen: 'mistakes', target: 'mistakes-summary', title: 'Your recitation',
    description: 'This summary counts mistakes recorded when you were the reciter, including repeated mistakes.' },
  { screen: 'mistakes', target: 'mistakes-history', title: 'Revisit a mistake',
    description: 'Select a recorded word to see its history. Open in Quran takes you back to that word.' },
  { screen: 'settings', target: 'settings-section', title: 'Replay the guide',
    description: 'Choose Show Tutorial under Help & Tutorial in Settings to practise again.' },
  { screen: 'classroom', phoneOnly: true, target: 'open-details', action: 'click', title: 'Manage this session',
    description: 'Tap Details to find the option to delete your practice session.' },
  { screen: 'classroom', target: 'delete-btn', title: 'Back to your practice session',
    description: 'Deleting a session permanently removes its notes and mistakes. Skip the tour to keep this one.' },
  { screen: 'classroom', target: 'delete-btn', action: 'delete', title: 'Remove this session',
    description: 'Tap Delete and confirm to remove this practice session. Cancel to return here.' },
  { screen: 'dashboard', title: 'Ready to recite',
    description: 'Your practice session is gone. Add a contact or start a new session when you’re ready.' },
]

export const DESKTOP_TOUR_STEPS = TOUR_STEPS.filter(step => !step.phoneOnly)

// ── Tour persistence ──

const TOUR_COMPLETED_KEY = 'qurantrack:tour_completed';
const TOUR_AUTO_SHOWN_KEY = 'qurantrack:tour_auto_shown';
const TOUR_CLASS_ID_KEY = 'qurantrack:tour_class_id';

function getScopedKey(baseKey: string, userId?: string | null): string {
  return userId ? `${baseKey}:${userId}` : baseKey;
}

export function isTourCompleted(userId?: string | null): boolean {
  return localStorage.getItem(getScopedKey(TOUR_COMPLETED_KEY, userId)) === 'true';
}

export function markTourCompleted(userId?: string | null): void {
  localStorage.setItem(getScopedKey(TOUR_COMPLETED_KEY, userId), 'true');
}

export function hasTourBeenAutoShown(userId?: string | null): boolean {
  return (
    isTourCompleted(userId) ||
    localStorage.getItem(getScopedKey(TOUR_AUTO_SHOWN_KEY, userId)) === 'true'
  );
}

export function markTourAutoShown(userId?: string | null): void {
  localStorage.setItem(getScopedKey(TOUR_AUTO_SHOWN_KEY, userId), 'true');
}

export function resetTourCompleted(userId?: string | null): void {
  localStorage.removeItem(getScopedKey(TOUR_COMPLETED_KEY, userId));
}

/** Store the class ID created during the tour (for cleanup if interrupted) */
export function setTourClassId(id: string, userId?: string | null): void {
  localStorage.setItem(getScopedKey(TOUR_CLASS_ID_KEY, userId), id);
}

export function getTourClassId(userId?: string | null): string | null {
  return localStorage.getItem(getScopedKey(TOUR_CLASS_ID_KEY, userId));
}

export function clearTourClassId(userId?: string | null): void {
  localStorage.removeItem(getScopedKey(TOUR_CLASS_ID_KEY, userId));
}
