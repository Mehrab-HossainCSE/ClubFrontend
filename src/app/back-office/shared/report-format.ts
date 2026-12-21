/** Local date as yyyy-MM-dd (for <input type="date"> and the report APIs). */
export function isoDate(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** yyyy-MM-dd... as dd MMM yyyy (e.g. 20 Dec 2026), read as a calendar date (no time zone shift). */
export function displayDate(value: string | null | undefined): string {
  if (!value) {
    return '';
  }
  const [y, m, d] = value.substring(0, 10).split('-').map(Number);
  if (!y || !m || !d) {
    return value;
  }
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** Text of a period for the report filters, e.g. 01 Dec 2026 to 20 Dec 2026. */
export function displayPeriod(from: string, to: string): string {
  return from === to ? displayDate(from) : `${displayDate(from)} to ${displayDate(to)}`;
}
