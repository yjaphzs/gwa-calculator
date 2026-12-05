/**
 * Every input's length cap in one place, so the forms, the imports, and the
 * Firestore rules agree. Lengths count characters (code points), so an emoji
 * is one character.
 */
export const MAX_LENGTH = {
  /** Course code (subject form, imports). */
  code: 30,
  /** Course title (subject form, imports). */
  title: 120,
  /** Profile display name; the rules allow up to 100 for older profiles. */
  displayName: 50,
  /** College / program on the profile (also capped by the rules). */
  program: 100,
  /** Search boxes. */
  search: 100,
  /** A subject name in the guide's try-it calculator. */
  guideTitle: 60,
  /** RFC 5321's limit for an email address. */
  email: 254,
  /** New passwords (sign-in itself has no cap, so older passwords still work). */
  password: 128,
  /** Barkada name and nickname; the server checks the same lengths. */
  barkadaName: 30,
  nickname: 24,
  /** The join box takes a pasted invite link, not just the 8-character code. */
  joinCode: 200,
  /** Imported term and school year text, like the server's barkada term check. */
  term: 20,
} as const;

/** Shortest new password Firebase Auth accepts. */
export const MIN_PASSWORD = 6;

/** Import (file and QR) limits. */
export const IMPORT_LIMITS = {
  /** Largest backup file read, in bytes (5 MB). */
  fileBytes: 5 * 1024 * 1024,
  /** Working subjects; the Firestore rules allow the same. */
  subjects: 500,
  /** Saved semesters; the Firestore rules allow the same. */
  semesters: 100,
  /** Units a single subject can carry (decimals allowed in imports). */
  units: 10,
  /** Most QR codes one transfer can span. */
  qrFrames: 500,
  /** Longest id kept from an import (ours are 36-character UUIDs). */
  id: 100,
} as const;
