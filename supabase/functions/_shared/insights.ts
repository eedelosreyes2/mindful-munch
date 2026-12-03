// Shared by the iPhone app's local notification and the weekly-insight Edge Function.
// Callers convert each snack to local time first, since the server runs in UTC.

export interface InsightSnack {
  hour: number;
  dayIndex: number; // 0 = Sunday
  reason?: string | null;
}

export type ReasonLabeler = (reason: string) => string;

const DAYPART_PHRASES = ['in the morning', 'in the afternoon', 'in the evening', 'at night'];

function daypartForHour(hour: number): number {
  if (hour >= 6 && hour <= 11) return 0;
  if (hour >= 12 && hour <= 16) return 1;
  if (hour >= 17 && hour <= 20) return 2;
  return 3; // night: 21–23 and 0–5, wraps past midnight
}

function describeWhen(snacks: InsightSnack[]): string {
  const counts = [0, 0, 0, 0];
  for (const s of snacks) counts[daypartForHour(s.hour)] += 1;
  const phrase = DAYPART_PHRASES[counts.indexOf(Math.max(...counts))];
  return snacks.length > 1 ? `mostly ${phrase}` : phrase;
}

export const INSIGHT_TITLE = 'Your week in snacks';

// The same message every week: the most common reason, its share of the week, and when it tends to happen.
export function buildInsight(snacks: InsightSnack[], label: ReasonLabeler): string | null {
  const total = snacks.length;
  if (total === 0) return null;

  const counts = new Map<string, number>();
  for (const s of snacks) {
    if (s.reason) counts.set(s.reason, (counts.get(s.reason) ?? 0) + 1);
  }

  if (counts.size === 0) {
    const logged = total === 1 ? '1 snack' : `${total} snacks`;
    return `You logged ${logged} this week, ${describeWhen(snacks)}. Tag a reason next time to see what's behind them.`;
  }

  const [reason, count] = [...counts.entries()].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
  )[0];
  const when = describeWhen(snacks.filter((s) => s.reason === reason));
  const tagged = `tagged ${label(reason)}, ${when}.`;
  if (total === 1) return `Your one snack this week was ${tagged}`;
  if (count === total) return `All ${total} of your snacks this week were ${tagged}`;
  return `${count} of your ${total} snacks this week ${count === 1 ? 'was' : 'were'} ${tagged}`;
}
