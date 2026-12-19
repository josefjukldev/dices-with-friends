/** Public project id of the Firestore database (no API key is needed or checked for these calls). */
export const FIREBASE_PROJECT_ID = 'dices-with-friends';
export const MAX_GROUPS = 3;
/** Pull this much earlier than the newest document seen, to be safe against clock and ordering effects. */
export const CURSOR_OVERLAP_MS = 10 * 60 * 1000;
export const SYNC_INTERVAL_MS = 5 * 60 * 1000;
export const MIN_SYNC_GAP_MS = 20 * 1000;
export const MAX_PUSH_PER_RUN = 50;
/** Firestore rules accept at most this many characters of ciphertext per game (see firebase/firestore.rules). */
export const MAX_CT_CHARS = 30000;
/** An unreadable document is looked at again on each sync this many times, then given up. */
export const MAX_UNREADABLE_TRIES = 50;
/** Pause of automatic sync after the 1st, 2nd, 3rd... quota answer in a row (the last value repeats). */
export const QUOTA_PAUSE_MS = [10 * 60 * 1000, 30 * 60 * 1000, 2 * 60 * 60 * 1000, 6 * 60 * 60 * 1000];
