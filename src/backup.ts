import { readSettings } from './settings.ts';
import type { Settings } from './settings.ts';

const MARK = 'MARLEY1';

/** A short number that changes when any letter of the code changes. */
function check(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

/** Everything worth keeping, as text that survives any chat or note app. Sound and display choices stay with the phone. */
export function toCode({ level, paws, closet, tonight, seen }: Settings): string {
  const body = btoa(JSON.stringify({ level, paws, closet, tonight, seen })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${MARK}.${body}.${check(body)}`;
}

/** Reads a backup code into `now`. Null when the code is damaged or not complete. */
export function fromCode(code: string, now: Settings): Settings | null {
  // Chat apps like to break long lines.
  const [mark, body, sum] = code.replace(/\s+/g, '').split('.');
  if (mark !== MARK || !body || sum !== check(body)) return null;
  try {
    const { level, paws, closet, tonight, seen } = readSettings(JSON.parse(atob(body.replace(/-/g, '+').replace(/_/g, '/'))));
    return { ...now, level, paws, closet, tonight, seen };
  } catch {
    return null;
  }
}
