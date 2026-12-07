export function relativeChange(baseline: number | null, research: number | null) {
  if (baseline === null || research === null || !Number.isFinite(baseline) || !Number.isFinite(research) || baseline === 0) return null;
  return (research - baseline) / baseline * 100;
}
export function changeVerdict(change: number | null, lowerIsBetter: boolean | null) {
  if (change === null) return 'Not comparable';
  if (Math.abs(change) < .0005) return 'Unchanged';
  if (lowerIsBetter === null) return change < 0 ? 'Lower' : 'Higher';
  return (change < 0) === lowerIsBetter ? 'Improvement' : 'Degradation';
}
export const numberLabel = (value: number | null, unit = '', digits = 2) => value === null || !Number.isFinite(value) ? 'N/A' : `${value.toFixed(digits)}${unit}`;
export function reportSections(content: string) {
  return content.split(/^## /m).map((part, index) => {
    const [heading, ...body] = part.trim().split(/\r?\n/);
    return { heading: index === 0 ? 'Overview' : heading, body: index === 0 ? part.replace(/^# .*\r?\n/, '').trim() : body.join('\n').trim() };
  }).filter(section => section.body);
}
