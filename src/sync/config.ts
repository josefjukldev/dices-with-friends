/** Public project id of the Firestore database (no API key is needed or checked for these calls). */
export const FIREBASE_PROJECT_ID = 'dices-with-friends';
export const MAX_GROUPS = 3;
/** Pull this much earlier than the newest document seen, to be safe against clock and ordering effects. */
export const CURSOR_OVERLAP_MS = 10 * 60 * 1000;
export const SYNC_INTERVAL_MS = 5 * 60 * 1000;
export const MIN_SYNC_GAP_MS = 20 * 1000;
export const MAX_PUSH_PER_RUN = 50;
