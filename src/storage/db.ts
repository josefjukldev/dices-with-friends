import Dexie from 'dexie';
import type { Table } from 'dexie';
import type { Game, Group, Identity, Player, Preset, Settings, Turn } from './types';

export class FarkleDb extends Dexie {
  players!: Table<Player, string>;
  games!: Table<Game, string>;
  turns!: Table<Turn, string>;
  presets!: Table<Preset, string>;
  settings!: Table<Settings, string>;
  groups!: Table<Group, string>;
  identity!: Table<Identity, string>;

  constructor(name = 'dices-with-friends') {
    super(name);
    this.version(1).stores({
      players: 'id, name, lastUsedAt',
      games: 'id, status, createdAt, name',
      turns: 'id, gameId, [gameId+index], playerId',
      presets: 'id, name',
      settings: 'id'
    });
    // v2: group archive (Phase 2)
    this.version(2).stores({ groups: 'id' });
    // v3: this phone's identity for managed groups (Release 2)
    this.version(3).stores({ identity: 'id' });
  }
}

export let db = new FarkleDb();

/** Tests swap the database for an isolated one. */
export function swapDatabase(next: FarkleDb): void {
  db = next;
}
