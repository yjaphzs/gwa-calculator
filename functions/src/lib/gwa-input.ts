import type { GwaInput } from "./academic";
import { cleanText } from "./clean-text";

// The saved calculator state is written by the client, so a modified app could
// store impossible grades. Everything the leaderboard and barkadas compute
// passes through here first and keeps only well-formed subjects: the same
// ranges the app's import accepts (src/features/transfer/lib/import-items.ts).
// Pure, so the root `npm test` covers it.

const MARKS = new Set(["INC", "DRP", "W", "IP"]);
const MIN_GRADE = 1;
const MAX_GRADE = 5;
const MAX_UNITS = 10;
/** Term and school year text, like the barkada term check (`parseTerm`). */
const MAX_TERM = 20;

/** A saved semester, reduced to what the GWA and the term key need. */
export interface CheckedSemester {
  schoolYear: string;
  semester: string;
  subjects: GwaInput[];
}

type RawRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is RawRecord =>
  !!value && typeof value === "object" && !Array.isArray(value);

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/**
 * The subject's GWA fields when they're well formed, or null: units above 0
 * and at most 10, a known mark (or none), a boolean `excluded` (or none), and
 * for a subject that counts, a grade from 1 to 5.
 */
export function checkSubject(raw: unknown): GwaInput | null {
  if (!isRecord(raw)) return null;
  const { grade, units, excluded, mark } = raw;
  if (!isFiniteNumber(units) || units <= 0 || units > MAX_UNITS) return null;
  if (excluded != null && typeof excluded !== "boolean") return null;
  if (mark != null && !(typeof mark === "string" && MARKS.has(mark))) return null;
  if (!isFiniteNumber(grade)) return null;
  const counted = !excluded && mark == null;
  if (counted && (grade < MIN_GRADE || grade > MAX_GRADE)) return null;

  const subject: GwaInput = { grade, units };
  if (excluded === true) subject.excluded = true;
  if (typeof mark === "string") subject.mark = mark;
  return subject;
}

/** The well-formed subjects of a stored list; anything else is left out. */
export function wellFormedSubjects(raw: unknown): GwaInput[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(checkSubject).filter((s): s is GwaInput => s !== null);
}

/**
 * Stored semesters with only their well-formed subjects, and their term text
 * cleaned and capped (a term the server can't parse is shown as typed).
 */
export function wellFormedSemesters(raw: unknown): CheckedSemester[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isRecord).map((s) => ({
    schoolYear: cleanText(s.schoolYear, MAX_TERM),
    semester: cleanText(s.semester, MAX_TERM),
    subjects: wellFormedSubjects(s.subjects),
  }));
}
