export function getDateOnly(date?: Date): string {
  const d = date ?? new Date();
  return d.toISOString().split("T")[0];
}

export function getIsoNow(): string {
  return new Date().toISOString();
}

export function calculateDurationMinutes(start: string, end: string): number {
  const startDt = new Date(start);
  const endDt = new Date(end);
  return Math.round((endDt.getTime() - startDt.getTime()) / (1000 * 60));
}
