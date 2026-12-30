/**
 * Returns true when the given month (1-12), day and year name a date that
 * exists in the Gregorian calendar, for example rejecting February 31 and
 * accepting February 29 only in leap years.
 */
export function isValidCalendarDate(month: number, day: number, year: number): boolean {
  if (![month, day, year].every(Number.isInteger)) return false;
  if (month < 1 || month > 12 || day < 1) return false;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day <= daysInMonth;
}
