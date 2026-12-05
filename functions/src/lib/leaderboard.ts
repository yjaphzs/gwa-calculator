import { randomInt } from "node:crypto";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";
import { logger } from "firebase-functions/v2";

import {
  computeGwa,
  getAcademicHonor,
  getLatinHonor,
  HONOR_MIN_UNITS,
  LEADERBOARD_MIN_SEMESTERS,
  LEADERBOARD_MIN_UNITS,
  LEADERBOARD_SEMESTER_MIN_UNITS,
} from "./academic";
import { cleanText } from "./clean-text";
import { wellFormedSemesters } from "./gwa-input";
import { rebuildSchoolBoards, schoolsOfHandle } from "./leaderboard-board";
import { normalizeTerm } from "./term";

const HANDLE_PREFIX = "anonymous";
const HANDLE_REGISTRY = "leaderboardHandles";
const SUMMARY_COLLECTION = "leaderboard";
const SEMESTER_COLLECTION = "leaderboardSemesters";

// Caps for the profile text published on the boards; the Firestore rules allow
// the same (school name 200, program 100, display name 100).
const MAX_SCHOOL_NAME = 200;
const MAX_PROGRAM = 100;
const MAX_DISPLAY_NAME = 100;

/**
 * Reserves a unique anonymous handle (e.g. "anonymous2421") in the server-only
 * `leaderboardHandles` registry. Stable per user: assigned once and reused
 * across opt-out / opt-in cycles.
 */
async function assignHandle(
  db: FirebaseFirestore.Firestore,
  uid: string,
): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = `${HANDLE_PREFIX}${randomInt(1000, 1000000)}`;
    const ref = db.collection(HANDLE_REGISTRY).doc(candidate);
    const assigned = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists) return null; // collision — retry with a new number
      tx.set(ref, { uid, createdAt: FieldValue.serverTimestamp() });
      return candidate;
    });
    if (assigned) return assigned;
  }
  throw new HttpsError(
    "internal",
    "Couldn't assign a leaderboard handle. Please try again.",
  );
}

/** Deletes every per-term semester entry belonging to a handle. */
async function deleteSemesterEntries(
  db: FirebaseFirestore.Firestore,
  handle: string,
): Promise<void> {
  const snap = await db
    .collection(SEMESTER_COLLECTION)
    .where("handle", "==", handle)
    .get();
  if (snap.empty) return;
  const batch = db.batch();
  snap.forEach((doc) => batch.delete(doc.ref));
  await batch.commit();
}

/**
 * Removes a handle's public board entries (overall + all per-term) without
 * touching their private settings — used when a participant's data drops below
 * the threshold so their opt-in is preserved for when they qualify again.
 */
export async function deletePublicEntries(handle: string): Promise<void> {
  const db = getFirestore();
  const schools = await schoolsOfHandle(handle);
  await db.doc(`${SUMMARY_COLLECTION}/${handle}`).delete();
  await deleteSemesterEntries(db, handle);
  await rebuildSchoolBoards(schools);
}

/**
 * Computes the caller's standings and publishes them to the public boards:
 *   - the overall (academic-summary) entry at `leaderboard/{handle}` with Latin
 *     honors — only when the record is reasonably *complete* (at least
 *     {@link LEADERBOARD_MIN_SEMESTERS} saved semesters AND
 *     {@link LEADERBOARD_MIN_UNITS} cumulative units), and
 *   - one per-term entry at `leaderboardSemesters/{handle}__{termKey}` for each
 *     saved semester with at least {@link LEADERBOARD_SEMESTER_MIN_UNITS} units,
 *     with scholarship honors.
 *
 * GWAs are read from the user's actual saved calculator state (Admin SDK) so the
 * boards reflect what's stored, not whatever the client claims. Stale entries
 * (e.g. a semester the user deleted, or an overall entry that no longer
 * qualifies) are reconciled away.
 *
 * Throws `failed-precondition` when the profile has no school or the user
 * doesn't qualify for *any* board yet.
 */
export async function publishLeaderboardEntry(
  uid: string,
  opts: { isAnonymous: boolean },
): Promise<{ handle: string }> {
  const db = getFirestore();

  const profileSnap = await db.doc(`users/${uid}`).get();
  const profile = profileSnap.exists ? profileSnap.data() ?? {} : {};
  const schoolId = typeof profile.schoolId === "string" ? profile.schoolId : "";
  if (!schoolId) {
    throw new HttpsError(
      "failed-precondition",
      "Choose your school before joining the leaderboard.",
    );
  }

  // Only well-formed subjects count, so a modified client can't publish an
  // impossible GWA (see gwa-input.ts).
  const stateSnap = await db.doc(`users/${uid}/calculator/state`).get();
  const semesters = wellFormedSemesters(
    stateSnap.exists ? stateSnap.data()?.semesters : [],
  );
  const allSubjects = semesters.flatMap((s) => s.subjects);
  const { gwa, totalUnits } = computeGwa(allSubjects);

  // Evaluate each saved semester: count the non-empty ones (for the overall
  // "complete record" gate) and collect the ones that qualify for a term board.
  const semesterCandidates: {
    termKey: string;
    termLabel: string;
    gwa: number;
    totalUnits: number;
  }[] = [];
  let nonEmptySemesters = 0;
  for (const sem of semesters) {
    const { gwa: sGwa, totalUnits: sUnits } = computeGwa(sem.subjects);
    if (sUnits > 0) nonEmptySemesters++;
    if (sGwa === null || sUnits < LEADERBOARD_SEMESTER_MIN_UNITS) continue;
    const term = normalizeTerm(sem.schoolYear, sem.semester);
    semesterCandidates.push({
      termKey: term.key,
      termLabel: term.label,
      gwa: sGwa,
      totalUnits: sUnits,
    });
  }

  // The overall board represents a complete academic summary — it needs both a
  // full semester count and a full unit load.
  const overallQualifies =
    gwa !== null &&
    totalUnits >= LEADERBOARD_MIN_UNITS &&
    nonEmptySemesters >= LEADERBOARD_MIN_SEMESTERS;

  if (!overallQualifies && semesterCandidates.length === 0) {
    throw new HttpsError(
      "failed-precondition",
      `To appear on the leaderboard, save a semester with at least ${LEADERBOARD_SEMESTER_MIN_UNITS} units, or complete ${LEADERBOARD_MIN_SEMESTERS} semesters and ${LEADERBOARD_MIN_UNITS} units for the overall board.`,
    );
  }

  const settingsRef = db.doc(`users/${uid}/leaderboard/settings`);
  const settingsSnap = await settingsRef.get();
  const existingHandle =
    settingsSnap.exists && typeof settingsSnap.data()?.handle === "string"
      ? (settingsSnap.data()!.handle as string)
      : null;
  const handle = existingHandle ?? (await assignHandle(db, uid));
  // Schools this handle is on now, so a board they leave (e.g. after a school
  // change) is rebuilt along with the current one.
  const previousSchools = existingHandle ? await schoolsOfHandle(handle) : new Set<string>();

  // Shared identity projection — never leaks uid/email; respects anonymity.
  // Profile text is written by the client, so it's cleaned and capped before
  // other students see it.
  const identity = {
    handle,
    schoolId,
    schoolName: cleanText(profile.schoolName, MAX_SCHOOL_NAME) || schoolId,
    schoolType: profile.schoolType === "university" ? "university" : "college",
    program: cleanText(profile.program, MAX_PROGRAM) || null,
    displayName: opts.isAnonymous
      ? null
      : cleanText(profile.displayName, MAX_DISPLAY_NAME) || null,
    photoURL: opts.isAnonymous
      ? null
      : typeof profile.photoURL === "string"
        ? profile.photoURL
        : null,
    isAnonymous: opts.isAnonymous,
  };

  // 1. Overall entry — only when the record is complete enough; otherwise drop
  //    any stale one so an incomplete record never lingers on the overall board.
  if (overallQualifies && gwa !== null) {
    await db.doc(`${SUMMARY_COLLECTION}/${handle}`).set({
      ...identity,
      gwa,
      totalUnits,
      honor: totalUnits >= HONOR_MIN_UNITS ? getLatinHonor(gwa) : null,
      updatedAt: FieldValue.serverTimestamp(),
    });
  } else {
    await db.doc(`${SUMMARY_COLLECTION}/${handle}`).delete();
  }

  // 2. Per-term entries — scholarship honors, one per qualifying semester.
  const semesterEntries = new Map<string, Record<string, unknown>>();
  for (const c of semesterCandidates) {
    semesterEntries.set(`${handle}__${c.termKey}`, {
      ...identity,
      gwa: c.gwa,
      totalUnits: c.totalUnits,
      honor: getAcademicHonor(c.gwa),
      termKey: c.termKey,
      termLabel: c.termLabel,
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  // Reconcile the per-term entries (set new, drop stale).
  const existing = await db
    .collection(SEMESTER_COLLECTION)
    .where("handle", "==", handle)
    .get();
  const batch = db.batch();
  existing.forEach((doc) => {
    if (!semesterEntries.has(doc.id)) batch.delete(doc.ref);
  });
  for (const [docId, data] of semesterEntries) {
    batch.set(db.collection(SEMESTER_COLLECTION).doc(docId), data);
  }
  await batch.commit();
  await rebuildSchoolBoards([...previousSchools, schoolId]);

  await settingsRef.set(
    {
      optIn: true,
      handle,
      isAnonymous: opts.isAnonymous,
      updatedAt: FieldValue.serverTimestamp(),
      lastPublishedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  return { handle };
}

/**
 * Removes the caller from every public board (overall + all per-term entries)
 * and flips their settings to opt-out. Keeps the handle + registry entry so they
 * get the same handle back if they rejoin.
 */
export async function removeLeaderboardEntry(uid: string): Promise<void> {
  const db = getFirestore();
  const settingsRef = db.doc(`users/${uid}/leaderboard/settings`);
  const settingsSnap = await settingsRef.get();
  const handle =
    settingsSnap.exists && typeof settingsSnap.data()?.handle === "string"
      ? (settingsSnap.data()!.handle as string)
      : null;

  if (handle) {
    try {
      await deletePublicEntries(handle);
    } catch (err) {
      logger.warn("[leaderboard] failed to delete public entries (continuing)", {
        uid,
        err,
      });
    }
  }

  await settingsRef.set(
    { optIn: false, updatedAt: FieldValue.serverTimestamp() },
    { merge: true },
  );
}

// Reserved codenames: the auto-generated "anonymous<digits>" pattern plus a few
// role-ish words so nobody can impersonate the system or staff.
const RESERVED_HANDLES = new Set([
  "anonymous",
  "admin",
  "administrator",
  "moderator",
  "mod",
  "staff",
  "official",
  "support",
  "root",
  "system",
  "gwa",
  "leaderboard",
]);

/**
 * Validates + canonicalizes a user-chosen codename. Handles are lowercased so
 * uniqueness (and the public doc id) is unambiguous — "CoolGuy" and "coolguy"
 * are the same codename.
 */
export function validateHandle(raw: string): string {
  const handle = String(raw ?? "").trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(handle)) {
    throw new HttpsError(
      "invalid-argument",
      "Codename must be 3–20 characters using only letters, numbers, or underscores.",
    );
  }
  if (/^anonymous\d+$/.test(handle) || RESERVED_HANDLES.has(handle)) {
    throw new HttpsError(
      "invalid-argument",
      "That codename is reserved. Please choose another.",
    );
  }
  return handle;
}

/**
 * Sets the caller's leaderboard codename to a custom value. Reserves it
 * atomically in the handle registry (fails if another user owns it), releases
 * the previous handle (its registry slot + public board entries), stores the new
 * one, and republishes under it when the user is currently on the board.
 */
export async function chooseLeaderboardHandle(
  uid: string,
  raw: string,
): Promise<{ handle: string }> {
  const db = getFirestore();
  const handle = validateHandle(raw);

  const settingsRef = db.doc(`users/${uid}/leaderboard/settings`);
  const settingsSnap = await settingsRef.get();
  const data = settingsSnap.exists ? (settingsSnap.data() ?? {}) : {};
  const currentHandle =
    typeof data.handle === "string" ? (data.handle as string) : null;

  if (currentHandle === handle) {
    return { handle }; // no change
  }

  // Reserve the new handle (fail if someone else already holds it).
  const ref = db.collection(HANDLE_REGISTRY).doc(handle);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists && snap.data()?.uid !== uid) {
      throw new HttpsError(
        "already-exists",
        "That codename is already taken. Please choose another.",
      );
    }
    tx.set(ref, { uid, createdAt: FieldValue.serverTimestamp() });
  });

  // Release the previous handle: drop its public entries + registry slot so it
  // becomes available to others and no stale board rows linger under it.
  if (currentHandle) {
    try {
      await deletePublicEntries(currentHandle);
      await db.collection(HANDLE_REGISTRY).doc(currentHandle).delete();
    } catch (err) {
      logger.warn("[leaderboard] failed to release old handle (continuing)", {
        uid,
        err,
      });
    }
  }

  await settingsRef.set(
    { handle, updatedAt: FieldValue.serverTimestamp() },
    { merge: true },
  );

  // Republish under the new handle if they're currently on the board.
  if (data.optIn === true) {
    await publishLeaderboardEntry(uid, { isAnonymous: data.isAnonymous !== false });
  }

  return { handle };
}
