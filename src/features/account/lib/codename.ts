// Must match the server's validation in functions/src/lib/leaderboard.ts.
export const CODENAME_RE = /^[a-z0-9_]{3,20}$/;
export const CODENAME_MAX = 20;

/** For the codename's onChange: lowercase letters, digits and underscores only, at most 20. */
export function typingCodename(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, CODENAME_MAX);
}
