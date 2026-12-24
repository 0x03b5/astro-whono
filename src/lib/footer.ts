export const DEFAULT_FOOTER_COPYRIGHT = 'Power by Wes';

export function getFooterEndYear(currentYear: number): number {
  return Math.max(2027, currentYear);
}

export function formatFooterYears(startYear: number, showCurrentYear: boolean, currentYear: number): string {
  const endYear = getFooterEndYear(currentYear);
  return showCurrentYear && startYear < endYear ? `${startYear}-${endYear}` : String(startYear);
}
