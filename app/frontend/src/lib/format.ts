export const formatIndian = (n: number): string => Number(n).toLocaleString('en-IN');

export const plural = (n: number, one: string, many: string): string =>
  `${n} ${n === 1 ? one : many}`;

/** 83 -> "00:01:23" */
export function timecode(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** With frames, for the landing page viewfinder: 51.29 -> "00:00:51:07" (25 fps) */
export function timecodeFrames(totalSeconds: number): string {
  const frames = Math.floor((totalSeconds % 1) * 25);
  return `${timecode(totalSeconds)}:${String(frames).padStart(2, '0')}`;
}

export const millions = (n: number): string => `${(n / 1e6).toFixed(2)} million`;
