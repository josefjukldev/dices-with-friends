// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FarkleDb, swapDatabase } from '../../src/storage/db';
import * as repo from '../../src/storage/repo';
import { useGame } from '../../src/state/gameStore';
import { HOUSE_RULES } from '../../src/engine/presets';
import { parseHash } from '../../src/ui/router';

const input = (name = 'Night') => ({
  name,
  players: [
    { name: 'Ann', colour: '#000' },
    { name: 'Bob', colour: '#111' },
    { name: 'Cy', colour: '#222' }
  ],
  rules: HOUSE_RULES,
  end: { type: 'target' as const, targetScore: 500 }
});

let n = 0;
beforeEach(() => {
  swapDatabase(new FarkleDb('wave1-' + n++));
  useGame.setState({ game: undefined, turns: [], error: undefined });
});
afterEach(() => vi.restoreAllMocks());

/** Plays one 500-point bank for the current player, which reaches the 500 target. */
async function bank500() {
  const s = useGame.getState();
  await s.startTurn();
  await s.addStep({ points: 500, source: 'manual' });
  return s.recordTurn('banked');
}

describe('starting a game is safe', () => {
  it('a storage failure while creating a game shows the error and keeps the old state', async () => {
    vi.spyOn(repo, 'saveGame').mockRejectedValueOnce(new Error('disk full'));
    expect(await useGame.getState().createGame(input())).toBe(false);
    expect(useGame.getState().game).toBeUndefined();
    expect(useGame.getState().error?.message).toBe('disk full');
    expect(useGame.getState().error?.retry).toBeTypeOf('function');
  });

  it('create and archive never interleave (both go through the action queue)', async () => {
    await useGame.getState().createGame(input());
    while ((await bank500()) !== 'final');
    const s = useGame.getState();
    const [id] = await Promise.all([s.archive(), s.createGame(input('Next'))]);
    expect(id).toBeTypeOf('string');
    const archived = await repo.getGame(id!);
    expect(archived?.status).toBe('archived');
    expect(useGame.getState().game?.name).toBe('Next');
  });

  it('a storage failure while forgetting shows the error', async () => {
    await useGame.getState().createGame(input());
    vi.spyOn(repo, 'forgetGame').mockRejectedValueOnce(new Error('locked'));
    await useGame.getState().forget();
    expect(useGame.getState().game).toBeDefined();
    expect(useGame.getState().error?.message).toBe('locked');
  });
});

describe('rematch', () => {
  it('keeps players, rules and end condition, rotates the first player and numbers the name', async () => {
    await useGame.getState().createGame(input());
    const r = useGame.getState().rematchInput()!;
    expect(r.players.map((p) => p.name)).toEqual(['Bob', 'Cy', 'Ann']);
    expect(r.rules).toEqual(HOUSE_RULES);
    expect(r.end).toEqual({ type: 'target', targetScore: 500 });
    expect(r.name).toBe('Night (2)');
    await useGame.getState().createGame(r);
    expect(useGame.getState().rematchInput()!.name).toBe('Night (3)');
  });
});

describe('router', () => {
  it('parses known routes and falls back to home for unknown ones', () => {
    expect(parseHash('#/game/abc/new')).toEqual({ name: 'game', arg: 'abc', sub: 'new' });
    expect(parseHash('')).toEqual({ name: 'home', arg: undefined, sub: undefined });
    expect(parseHash('#/nope/1')).toEqual({ name: 'home' });
  });
});

describe('backup reminder (B-05)', async () => {
  const { shouldRemindBackup } = await import('../../src/storage/backupReminder');
  const DAY = 86_400_000;
  const now = 100 * DAY;
  const games = (n: number, at = now - DAY) => Array.from({ length: n }, (_, i) => ({ createdAt: at + i }));
  const on = { backupReminder: true };
  it('stays quiet for a few fresh games, speaks after five or after a month', () => {
    expect(shouldRemindBackup(games(2), on, now)).toBe(false);
    expect(shouldRemindBackup(games(5), on, now)).toBe(true);
    expect(shouldRemindBackup(games(2, now - 40 * DAY), on, now)).toBe(true);
  });
  it('respects a backup, a snooze and the switch', () => {
    expect(shouldRemindBackup(games(5), { ...on, lastExportAt: now }, now)).toBe(false);
    expect(shouldRemindBackup(games(5), { ...on, backupSnoozeUntil: now + DAY }, now)).toBe(false);
    expect(shouldRemindBackup(games(5), { backupReminder: false }, now)).toBe(false);
    expect(shouldRemindBackup([], on, now)).toBe(false);
  });
});
