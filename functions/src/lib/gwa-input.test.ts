import { describe, expect, it } from "vitest";

import { computeGwa } from "./academic";
import { checkSubject, wellFormedSemesters, wellFormedSubjects } from "./gwa-input";

const graded = { id: "1", code: "MATH101", title: "Calculus", grade: 1.25, units: 3 };

describe("checkSubject", () => {
  it("keeps a well-formed subject's GWA fields", () => {
    expect(checkSubject(graded)).toEqual({ grade: 1.25, units: 3 });
    expect(checkSubject({ ...graded, units: 1.5 })).toEqual({ grade: 1.25, units: 1.5 });
    expect(checkSubject({ ...graded, excluded: true, grade: 0 })).toEqual({ grade: 0, units: 3, excluded: true });
    expect(checkSubject({ ...graded, mark: "INC", grade: 0 })).toEqual({ grade: 0, units: 3, mark: "INC" });
    expect(checkSubject({ ...graded, excluded: false, mark: null })).toEqual({ grade: 1.25, units: 3 });
  });

  it("drops counted grades outside 1 to 5", () => {
    expect(checkSubject({ ...graded, grade: 0 })).toBeNull();
    expect(checkSubject({ ...graded, grade: 0.5 })).toBeNull();
    expect(checkSubject({ ...graded, grade: 5.5 })).toBeNull();
    expect(checkSubject({ ...graded, grade: "1.00" })).toBeNull();
    expect(checkSubject({ ...graded, grade: Number.NaN })).toBeNull();
  });

  it("drops units outside 0 < u ≤ 10", () => {
    expect(checkSubject({ ...graded, units: 0 })).toBeNull();
    expect(checkSubject({ ...graded, units: -3 })).toBeNull();
    expect(checkSubject({ ...graded, units: 11 })).toBeNull();
    expect(checkSubject({ ...graded, units: Number.POSITIVE_INFINITY })).toBeNull();
  });

  it("drops unknown marks and non-boolean flags", () => {
    expect(checkSubject({ ...graded, mark: "PASS" })).toBeNull();
    expect(checkSubject({ ...graded, excluded: "yes" })).toBeNull();
    expect(checkSubject(null)).toBeNull();
    expect(checkSubject([graded])).toBeNull();
  });
});

describe("wellFormedSubjects / wellFormedSemesters", () => {
  it("can't be pushed below 1.00 by a tampered subject", () => {
    const tampered = [graded, { ...graded, grade: 0.01, units: 10 }, { ...graded, units: 1e9 }];
    expect(computeGwa(wellFormedSubjects(tampered))).toEqual({ gwa: 1.25, totalUnits: 3 });
  });

  it("returns empty lists for anything that isn't a list", () => {
    expect(wellFormedSubjects("x")).toEqual([]);
    expect(wellFormedSemesters({ 0: graded })).toEqual([]);
  });

  it("keeps each semester's term, cleaned and capped, with its good subjects", () => {
    const semesters = [
      { schoolYear: " 2025-2026 ", semester: "First", subjects: [graded, { ...graded, grade: 9 }] },
      "junk",
      { schoolYear: "<b>".repeat(20), semester: 3, subjects: "none" },
    ];
    expect(wellFormedSemesters(semesters)).toEqual([
      { schoolYear: "2025-2026", semester: "First", subjects: [{ grade: 1.25, units: 3 }] },
      { schoolYear: "bbbbbbbbbbbbbbbbbbbb", semester: "", subjects: [] },
    ]);
  });
});
