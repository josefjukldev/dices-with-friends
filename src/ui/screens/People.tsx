import { useState } from 'react';
import { Sheet } from '../components';
import { buildPeople, mergeAlias, possibleDuplicates, unmergeAlias } from '../../review/people';
import type { Aliases, PersonRow } from '../../review/people';
import { useSettings } from '../../state/settingsStore';
import type { Game, Group } from '../../storage/types';
import { useT } from '../../i18n';
import { useFmt } from '../format';

/** Everyone in the archive, with the groups they appear in. Merging spellings lives here. */
export function PeopleTab({ games, groups, aliases }: { games: Game[] | null; groups: Group[]; aliases: Aliases }) {
  const t = useT();
  const { update } = useSettings();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  if (!games) return null;
  const all = buildPeople(games, aliases, groups);
  const rows = all.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const dupes = possibleDuplicates(all);
  const shown = all.find((p) => p.key === open);
  return (
    <>
      <p className="muted body-text">{t('people.intro')}</p>
      {dupes.length > 0 && (
        <div className="card col" role="status">
          <strong>{t('people.dupes')}</strong>
          {dupes.slice(0, 3).map(([a, b]) => (
            <div key={a.key + b.key} className="row gap stepper-row">
              <span className="grow">
                {b.name} → {a.name}
              </span>
              <button
                type="button"
                className="btn btn-outline small-btn"
                aria-label={t('people.mergeAria', { from: b.name, to: a.name })}
                onClick={() => update({ nameAliases: mergeAlias(aliases, b.name, a.name) })}
              >
                {t('alias.merge')}
              </button>
            </div>
          ))}
        </div>
      )}
      {all.length === 0 && <div className="banner">{t('people.empty')}</div>}
      {all.length > 6 && (
        <label className="field">
          <span className="eyebrow">{t('people.search')}</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      )}
      <div className="list">
        {rows.map((p) => (
          <button key={p.key} type="button" className="card row between tap" onClick={() => setOpen(p.key)}>
            <span className="col">
              <strong>{p.name}</strong>
              <small className="muted">
                {p.groupIds.length > 0
                  ? groups
                      .filter((g) => p.groupIds.includes(g.id))
                      .map((g) => g.name)
                      .join(', ')
                  : t('people.noGroup')}
              </small>
            </span>
            <small className="muted">{t('people.games', { n: p.games })}</small>
          </button>
        ))}
      </div>
      {shown && <PersonSheet person={shown} groups={groups} aliases={aliases} others={all} onClose={() => setOpen(null)} />}
    </>
  );
}

export function PersonSheet({
  person,
  groups,
  aliases,
  others,
  onClose
}: {
  person: PersonRow;
  groups: Group[];
  aliases: Aliases;
  others?: PersonRow[];
  onClose: () => void;
}) {
  const t = useT();
  const f = useFmt();
  const { update } = useSettings();
  const [target, setTarget] = useState('');
  const names = (others ?? []).filter((o) => o.key !== person.key);
  return (
    <Sheet title={person.name} onClose={onClose}>
      <p className="muted">
        {t('people.games', { n: person.games })}
        {person.lastPlayedAt > 0 && ` · ${t('people.last', { date: f.date(person.lastPlayedAt) })}`}
      </p>
      <p className="muted small">
        {person.groupIds.length > 0
          ? groups
              .filter((g) => person.groupIds.includes(g.id))
              .map((g) => g.name)
              .join(', ')
          : t('people.noGroup')}
      </p>
      {person.spellings.length > 0 && <h3 className="eyebrow">{t('alias.current')}</h3>}
      <div className="card flush">
        {person.spellings.map((s) => (
          <div key={s} className="row gap stepper-row">
            <span className="grow">{s}</span>
            <button
              type="button"
              className="btn btn-quiet small-btn"
              aria-label={t('alias.remove', { name: s })}
              onClick={() => update({ nameAliases: unmergeAlias(aliases, s) })}
            >
              {t('alias.removeShort')}
            </button>
          </div>
        ))}
      </div>
      {names.length > 0 && (
        <>
          <label className="field">
            <span className="eyebrow">{t('people.countAs', { name: person.name })}</span>
            <select className="select" value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">{t('alias.choose')}</option>
              {names.map((n) => (
                <option key={n.key} value={n.name}>
                  {n.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!target}
            onClick={async () => {
              await update({ nameAliases: mergeAlias(aliases, person.name, target) });
              onClose();
            }}
          >
            {t('alias.merge')}
          </button>
        </>
      )}
      <a className="btn btn-outline" href="#/stats">
        {t('people.stats')}
      </a>
    </Sheet>
  );
}
