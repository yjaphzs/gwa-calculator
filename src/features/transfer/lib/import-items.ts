import { IMPORT_LIMITS, MAX_LENGTH } from "@/config/limits";
import { SUBJECT_MARKS, type SubjectMark } from "@/lib/academic";
import { cleanText } from "@/lib/sanitize";
import type { Semester, Subject } from "@/types";

// Per-item checks for a backup file or QR transfer. Each error is worded for
// the user and names the item ("Subject 3 has an invalid grade."). Text is
// cleaned and capped rather than rejected, so older backups still import.

const MARKS = new Set<string>(SUBJECT_MARKS.map((m) => m.value));

type RawRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is RawRecord {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

const problem = (where: string, what: string) => new Error(`${where} ${what}.`);

function isNumberIn(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

function parseId(value: unknown, where: string): string {
  if (typeof value !== "string" || !value || value.length > IMPORT_LIMITS.id) {
    throw problem(where, "has an invalid id");
  }
  return value;
}

function parseText(value: unknown, max: number, where: string, field: string): string {
  if (typeof value !== "string") throw problem(where, `has an invalid ${field}`);
  return cleanText(value, max);
}

/** Term and school year: any cleaned text of 1–20 characters, like the server's barkada check. */
function parseTermText(value: unknown, where: string, field: string): string {
  const text = typeof value === "string" ? cleanText(value, Number.POSITIVE_INFINITY) : "";
  if (!text || Array.from(text).length > MAX_LENGTH.term) throw problem(where, `has an invalid ${field}`);
  return text;
}

/**
 * One subject. A counted subject needs a grade from 1 to 5; a marked one
 * (stored as 0) or an excluded one may hold 0 to 5. Units are above 0 and at
 * most 10, decimals allowed (other schools' scales).
 */
export function parseSubject(raw: unknown, where: string): Subject {
  if (!isRecord(raw)) throw problem(where, "isn't a subject");
  const id = parseId(raw.id, where);
  const code = parseText(raw.code, MAX_LENGTH.code, where, "course code");
  const title = parseText(raw.title, MAX_LENGTH.title, where, "course title");
  const { excluded, mark, grade, units } = raw;
  if (excluded != null && typeof excluded !== "boolean") throw problem(where, "has an invalid excluded setting");
  if (mark != null && !(typeof mark === "string" && MARKS.has(mark))) throw problem(where, "has an unknown mark");
  const counted = !excluded && mark == null;
  if (!isNumberIn(grade, counted ? 1 : 0, 5)) throw problem(where, "has an invalid grade");
  if (!isNumberIn(units, 0, IMPORT_LIMITS.units) || units === 0) throw problem(where, "has invalid units");

  // Only known keys, and the flags only when set (Firestore rejects undefined).
  const subject: Subject = { id, code, title, grade, units };
  if (excluded === true) subject.excluded = true;
  if (mark != null) subject.mark = mark as SubjectMark;
  return subject;
}

/** One saved semester and its subjects. */
export function parseSemester(raw: unknown, where: string): Semester {
  if (!isRecord(raw)) throw problem(where, "isn't a semester");
  const id = parseId(raw.id, where);
  const semester = parseTermText(raw.semester, where, "semester name");
  const schoolYear = parseTermText(raw.schoolYear, where, "school year");
  if (!Array.isArray(raw.subjects)) throw problem(where, "has no subject list");
  const subjects = raw.subjects.map((s, i) => parseSubject(s, `Subject ${i + 1} in ${where.toLowerCase()}`));
  assertUniqueIds(subjects, (i) => `Subject ${i + 1} in ${where.toLowerCase()}`);
  return { id, semester, schoolYear, subjects };
}

/** Ids are unique within each list (working subjects, semesters, one semester's subjects). */
export function assertUniqueIds(items: { id: string }[], label: (index: number) => string): void {
  const seen = new Set<string>();
  items.forEach((item, i) => {
    if (seen.has(item.id)) throw problem(label(i), "has the same id as an earlier one");
    seen.add(item.id);
  });
}
