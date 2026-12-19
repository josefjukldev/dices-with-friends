import type { EndCondition, Id, RuleSet, Step } from '../engine/types';
import type { GameStatus, TurnResult } from '../engine/game';
import type { TurnState } from '../engine/turn';
import type { RankRow } from '../engine/ranking';
import type { GameReview } from '../review/types';

export type { Id };

export interface Player {
  id: Id;
  name: string;
  colour: string;
  lastUsedAt: number;
}

export interface GamePlayer {
  playerId: Id;
  name: string;
  colour: string;
  seat: number;
}

export interface Turn {
  id: Id;
  gameId: Id;
  playerId: Id;
  round: number;
  index: number;
  steps: Step[];
  result: TurnResult;
  turnTotal: number;
  /** Unbanked points lost to a bust or discard. */
  lostTotal: number;
  penalty: number;
  hotDiceCount: number;
  rollsCount: number;
  startedAt: number;
  endedAt: number;
  scoreBefore: number;
  scoreAfter: number;
  edited?: { at: number; previousTotal: number; previousResult: string }[];
  inFinalRound: boolean;
  /** The turn that ended a time-limited game. */
  timeUp?: boolean;
}

export interface GameTimer {
  elapsedMs: number;
  running: boolean;
  lastResumeAt?: number;
}

export interface GameResult {
  ranking: RankRow[];
  winnerIds: Id[];
}

export interface Game {
  id: Id;
  name: string;
  createdAt: number;
  endedAt?: number;
  lastActivityAt: number;
  timezoneOffsetMin: number;
  location?: { lat: number; lon: number; accuracyM?: number; label?: string };
  placeLabel?: string;
  players: GamePlayer[];
  rules: RuleSet;
  endCondition: EndCondition;
  timer?: GameTimer;
  status: GameStatus;
  currentPlayerIndex: number;
  round: number;
  finalRound?: { triggeredBy: Id; remaining: Id[] };
  scores: Record<Id, number>;
  consecutiveBusts: Record<Id, number>;
  turnsPlayed: Record<Id, number>;
  turnCount: number;
  activeTurn?: ActiveTurnState;
  result?: GameResult;
  review?: GameReview;
  /** The group this game is played in and shared with. Absent: private, never uploaded. */
  groupId?: string;
  /** Set when the game was imported from another device ("shared by a friend"). */
  origin?: { deviceId: string; importedAt: number; groupId?: string };
}

export interface ActiveTurnState {
  playerId: Id;
  turn: TurnState;
  startedAt: number;
  /** false until the player pressed "Start turn" on the hand-over screen. */
  started: boolean;
}

/** This phone's identity for managed groups: two key pairs made on the device. Never uploaded; not part of backups. */
export interface Identity {
  id: 'me';
  name: string;
  signPub: string;
  signPriv: JsonWebKey;
  dhPub: string;
  dhPriv: JsonWebKey;
}

/** One entry of a managed group's roster log: an admin- (or member-) signed operation, already verified. */
export interface LogEntry {
  /** Document id in Firestore (`log-...`). */
  id: string;
  /** The signed body (JSON text) and its signature. */
  b: string;
  s: string;
}

export interface Group {
  id: string;
  name: string;
  /** AES-256 key, base64url. Never leaves the devices except inside the invite link. */
  key: string;
  createdAt: number;
  joinedAt: number;
  autoShare: boolean;
  includePlace: boolean;
  /** ISO time: pull documents created at or after this. */
  cursor?: string;
  /** Game ids known to be in the group already (uploaded by us or received). */
  syncedIds: string[];
  /** `managed`: members, admin and key epochs (Release 2). Absent or `open`: one shared key for everyone. */
  mode?: 'open' | 'managed';
  /** My role in a managed group. `pending`: claimed an invite, waiting for the admin. */
  role?: 'admin' | 'member' | 'pending' | 'deactivated' | 'removed';
  /** Admin public key pinned in the group's root document. */
  adminPub?: string;
  /** Group key by epoch number (managed groups). `key` holds the first one. */
  epochKeys?: Record<string, string>;
  /** Newest epoch this phone knows. */
  epoch?: number;
  /** Verified roster operations, oldest first. */
  log?: LogEntry[];
  /** Operations that could not be read yet (key not here yet): tried again later. */
  heldOps?: Record<string, { e: number; iv: string; ct: string; createdAt: string }>;
  /** Cursor for the `ops` collection. */
  opsCursor?: string;
  /** Admin: invitations created here, with the secret needed to read the claim. */
  invites?: Record<string, { label: string; secret: string; createdAt: number }>;
  /** Admin: people who opened an invite and wait for approval. */
  claims?: Record<string, { name: string; signPub: string; dhPub: string; at: number }>;
  /** Joiner: the invite this phone claimed. */
  myInvite?: { id: string; secret: string };
  /** Game ids known to be in the group's remote store (sent, received or seen again). Tells which games belong to the group. */
  gameIds?: string[];
  /** Set once the group's full document list has been read to fill `gameIds`. */
  indexed?: boolean;
  /** Games that are too big for the group archive: not retried. */
  tooLargeIds?: string[];
  /** Documents that could not be read yet (maybe written by a newer app): looked at again a few times. */
  unreadable?: Record<string, { createdAt: string; tries: number }>;
  lastSyncAt?: number;
  lastError?: string;
  /** After a quota or rate-limit answer: no automatic sync before this time. Grows with each repeat. */
  pausedUntil?: number;
  /** Consecutive quota answers, for the growing pause. */
  quotaStrikes?: number;
  received: number;
}

export interface Preset {
  id: Id;
  name: string;
  builtIn: boolean;
  rules: RuleSet;
  createdAt: number;
  updatedAt: number;
}

export interface Settings {
  id: 'singleton';
  language: 'cs' | 'en';
  /** 'seasonal' (default): game night, with Christmas from 1 Dec to 6 Jan. */
  theme: 'seasonal' | 'gamenight' | 'christmas' | 'light' | 'dark';
  /** Set once the old Christmas default has been moved to 'seasonal'. */
  seasonalMigrated?: boolean;
  saveLocationByDefault: boolean;
  sound: boolean;
  vibration: boolean;
  defaultPresetId: string;
  lastEndCondition?: EndCondition;
  lastPlayerIds: Id[];
  /** Random id of this install; sent along with shared games, never personal data. */
  deviceId?: string;
  /** The group chosen for the last new game. */
  lastGroupId?: string;
  /** Alias (lower case) -> display name it should be counted as in statistics. */
  nameAliases?: Record<string, string>;
  /** When the archive was last exported to a file. */
  lastExportAt?: number;
  /** Remind about a backup after several new games or a month. */
  backupReminder: boolean;
  backupSnoozeUntil?: number;
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'singleton',
  language: 'cs',
  theme: 'seasonal',
  seasonalMigrated: true,
  saveLocationByDefault: false,
  sound: false,
  vibration: true,
  defaultPresetId: 'house',
  lastPlayerIds: [],
  nameAliases: {},
  backupReminder: true
};
