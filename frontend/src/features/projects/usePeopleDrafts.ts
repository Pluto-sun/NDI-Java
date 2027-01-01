import { useRef, useState } from 'react';
import { leaderDefault, leaderNeedsReview, type AccountSource } from './leaderDefault';
import { usePeopleDirectory } from './usePeopleDirectory';
import type { ProjectDetail, ProjectResponsiblePerson } from '../../shared/projects/types';
type Draft = {
  key: string;
  source: AccountSource;
  scope: string;
  person: ProjectResponsiblePerson;
};
export function usePeopleDrafts(project: ProjectDetail, open: boolean, search: string) {
  const nextKey = useRef(0);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const scope = JSON.stringify([project.id, project.provinceId, project.cityId]);
  const directory = usePeopleDirectory(open, project.id, scope, search);
  const { base } = directory;
  const occupied = drafts.map((d) => d.person.userId);
  const rows = drafts.map(({ source, person }) => {
    if (person.responsibility !== 'PROVINCE_LEADER' || !base || person.userId) return person;
    const { candidate } = leaderDefault(source, base, occupied);
    return candidate
      ? {
          ...person,
          userId: candidate.id,
          accountName: candidate.displayName,
          accountEnabled: true,
        }
      : person;
  });
  const invalid = drafts.some(
    (d) =>
      d.source === 'manual' &&
      d.person.responsibility === 'PROVINCE_LEADER' &&
      base &&
      leaderNeedsReview(scope, d.scope, d.person.userId, base),
  );
  function change(index: number, patch: Partial<ProjectResponsiblePerson>) {
    setDrafts((current) =>
      current.map((d, i) => {
        if (i !== index) return d;
        const person = { ...d.person, ...patch };
        if ('userId' in patch)
          return {
            ...d,
            person,
            source: patch.userId ? 'manual' : 'cleared',
            scope: person.responsibility === 'PROVINCE_LEADER' ? scope : '',
          };
        return { ...d, person };
      }),
    );
  }

  function start() {
    setDrafts(
      project.responsiblePersons.map((person) => ({
        key: person.id ?? 'old-' + nextKey.current++,
        source: 'existing',
        scope,
        person,
      })),
    );
  }
  function add() {
    const key = 'new-' + nextKey.current++;
    setDrafts((current) => [
      ...current,
      {
        key,
        source: 'new',
        scope,
        person: {
          id: null,
          name: '',
          responsibility: null,
          userId: null,
          accountName: null,
          accountEnabled: false,
        },
      },
    ]);
  }
  function remove(index: number) {
    setDrafts((current) => current.filter((_, i) => i !== index));
  }
  return { directory, drafts, rows, invalid, change, start, add, remove };
}
