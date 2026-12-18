import { useEffect } from 'react';
import { useSync } from '../../state/syncStore';
import type { Game, Group } from '../../storage/types';
import { groupOf } from '../../sync/share';
import { useT } from '../../i18n';

export const PRIVATE_FILTER = '__private';

/** '' = every game, PRIVATE_FILTER = games with no group on this phone, otherwise a group id. */
export function matchesGroup(game: Game, filter: string, groups: Pick<Group, 'id'>[]): boolean {
  if (!filter) return true;
  const own = groupOf(game, groups);
  return filter === PRIVATE_FILTER ? !own : own === filter;
}

/** Chips: All, one per group, Private. Hidden when the phone is in no group. */
export function GroupFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const t = useT();
  const { groups, loaded, load } = useSync();
  useEffect(() => {
    if (!loaded) void load();
  }, [loaded, load]);
  if (groups.length === 0) return null;
  const options = [
    { v: '', label: t('archive.all') },
    ...groups.map((g) => ({ v: g.id, label: g.name })),
    { v: PRIVATE_FILTER, label: t('group.private') }
  ];
  return (
    <div className="row gap wrap" role="group" aria-label={t('group.filter')}>
      {options.map((o) => (
        <button
          key={o.v || 'all'}
          type="button"
          className={'chip' + (value === o.v ? ' on' : '')}
          aria-pressed={value === o.v}
          onClick={() => onChange(o.v)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
