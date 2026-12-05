import { IMPORT_LIMITS } from "@/config/limits";
import {
  assertUniqueIds,
  isRecord,
  parseSemester,
  parseSubject,
} from "@/features/transfer/lib/import-items";
import type { CalculatorState, Semester, Subject } from "@/types";

function passes(check: () => unknown): boolean {
  try {
    check();
    return true;
  } catch {
    return false;
  }
}

export function isValidSubject(subject: unknown): subject is Subject {
  return passes(() => parseSubject(subject, "Subject"));
}

export function isValidSemester(semester: unknown): semester is Semester {
  return passes(() => parseSemester(semester, "Semester"));
}

/**
 * Validate parsed JSON from an export file (or QR payload) and normalize it to
 * a `CalculatorState`: every subject and semester is checked and rebuilt from
 * known keys only. Throws an `Error` whose message is safe to show the user.
 */
export function parseCalculatorImport(data: unknown): CalculatorState {
  if (!isRecord(data)) {
    throw new Error("Invalid file structure.");
  }
  if (!Array.isArray(data.subjects)) {
    throw new Error("Missing or invalid 'subjects' array.");
  }
  if (!Array.isArray(data.semesters)) {
    throw new Error("Missing or invalid 'semesters' array.");
  }
  // The same caps as the Firestore rules, so an import always syncs.
  if (data.subjects.length > IMPORT_LIMITS.subjects) {
    throw new Error(`The file has more than ${IMPORT_LIMITS.subjects} subjects.`);
  }
  if (data.semesters.length > IMPORT_LIMITS.semesters) {
    throw new Error(`The file has more than ${IMPORT_LIMITS.semesters} semesters.`);
  }

  const subjects = data.subjects.map((s, i) => parseSubject(s, `Subject ${i + 1}`));
  assertUniqueIds(subjects, (i) => `Subject ${i + 1}`);
  const semesters = data.semesters.map((s, i) => parseSemester(s, `Semester ${i + 1}`));
  assertUniqueIds(semesters, (i) => `Semester ${i + 1}`);

  // autosave field may be absent in older exports — default to true
  const autosave = typeof data.autosave === "boolean" ? data.autosave : true;

  return { subjects, semesters, autosave };
}
