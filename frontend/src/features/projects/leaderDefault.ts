export type AccountSource = 'existing' | 'new' | 'manual' | 'cleared';
type Candidate = { id: string; displayName: string };

// Blank searches already rank the eligible actor before the server's 100-row limit.
export function leaderDefault(
  source: AccountSource,
  candidates: Candidate[],
  occupied: (string | null)[],
) {
  if (source !== 'new') return { empty: false };
  const candidate = candidates.find((user) => !occupied.includes(user.id));
  return { candidate, empty: !candidate && candidates.length < 100 };
}

export function leaderNeedsReview(
  scope: string,
  selectedScope: string,
  userId: string | null,
  candidates: Candidate[],
) {
  return (
    !!userId &&
    scope !== selectedScope &&
    candidates.length < 100 &&
    !candidates.some((user) => user.id === userId)
  );
}
