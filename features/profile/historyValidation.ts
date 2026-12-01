// Rules for one competition-history row, shared by both places a dancer
// enters history: onboarding and the profile's HistorySection. They had
// drifted — onboarding accepted 1900, the profile rejected it, and neither
// had an upper bound, so 2099 went through.
//
// History is what a dancer has already competed in, so the year cannot be
// later than this one.

export const MIN_HISTORY_YEAR = 1900;

export function historyYearError(raw: string): string | null {
  const text = raw.trim();
  if (!text) return 'year is required';
  if (!/^\d{4}$/.test(text)) return 'year must be four digits';
  const year = Number(text);
  const max = new Date().getFullYear();
  if (year < MIN_HISTORY_YEAR || year > max) {
    return `year must be between ${MIN_HISTORY_YEAR} and ${max}`;
  }
  return null;
}

/** Every problem with the row, in field order. Empty means it can be saved. */
export function historyRowProblems(row: {
  eventName: string;
  year: string;
  contestName: string;
}): string[] {
  const problems: string[] = [];
  if (!row.eventName.trim()) problems.push('event name is required');
  const yearError = historyYearError(row.year);
  if (yearError) problems.push(yearError);
  if (!row.contestName.trim()) problems.push('contest name is required');
  return problems;
}
