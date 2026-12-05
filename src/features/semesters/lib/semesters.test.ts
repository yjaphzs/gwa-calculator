import { describe, expect, it } from "vitest";

import {
  addSemesterSubject,
  formatTermLabel,
  generateSchoolYears,
  isDuplicateTerm,
  isSchoolYear,
  isSemesterTerm,
  removeSemesterSubject,
  replaceSemesterSubject,
  restoreSemesterSubject,
  sortNewestFirst,
  sortOldestFirst,
} from "@/features/semesters/lib/semesters";
import type { Semester } from "@/types";

const sem = (id: string, semester: string, schoolYear: string): Semester => ({
  id,
  semester,
  schoolYear,
  subjects: [],
});

const semesters = [
  sem("b", "Second", "2024-2025"),
  sem("c", "First", "2025-2026"),
  sem("a", "First", "2024-2025"),
  sem("d", "Third", "2024-2025"),
];

describe("semester sorting", () => {
  it("sorts oldest first by year then term", () => {
    expect(sortOldestFirst(semesters).map((s) => s.id)).toEqual(["a", "b", "d", "c"]);
  });

  it("sorts newest first by year then term", () => {
    expect(sortNewestFirst(semesters).map((s) => s.id)).toEqual(["c", "d", "b", "a"]);
  });

  it("does not mutate the input", () => {
    const copy = [...semesters];
    sortOldestFirst(semesters);
    expect(semesters).toEqual(copy);
  });
});

describe("formatTermLabel", () => {
  it("formats the period label used by reports", () => {
    expect(formatTermLabel(sem("x", "First", "2025-2026"))).toBe(
      "First Semester, S.Y. 2025-2026",
    );
  });
});

describe("generateSchoolYears", () => {
  it("lists school years ending with the current one", () => {
    expect(generateSchoolYears(3, new Date(2026, 9, 28))).toEqual([
      "2026-2027",
      "2025-2026",
      "2024-2025",
    ]);
  });
});

describe("isSemesterTerm / isSchoolYear", () => {
  it("accepts only the picker's terms", () => {
    expect(isSemesterTerm("First")).toBe(true);
    expect(isSemesterTerm("Third")).toBe(true);
    expect(isSemesterTerm("Fourth")).toBe(false);
    expect(isSemesterTerm("first")).toBe(false);
  });

  it("accepts consecutive YYYY-YYYY years, including old ones", () => {
    expect(isSchoolYear("2025-2026")).toBe(true);
    expect(isSchoolYear("2009-2010")).toBe(true);
    expect(isSchoolYear("2025-2027")).toBe(false);
    expect(isSchoolYear("2025-26")).toBe(false);
    expect(isSchoolYear(" 2025-2026")).toBe(false);
    expect(isSchoolYear("<b>2025-2026")).toBe(false);
  });
});

describe("replaceSemesterSubject", () => {
  it("swaps one subject in one semester and leaves the rest alone", () => {
    const subject = { id: "x", code: "THESIS", title: "Thesis", grade: 0, units: 3, mark: "IP" as const };
    const other = sem("b", "Second", "2025-2026");
    const list = [{ ...sem("a", "First", "2025-2026"), subjects: [subject] }, { ...other, subjects: [subject] }];
    const graded = { id: "x", code: "THESIS", title: "Thesis", grade: 1.25, units: 3 };

    const next = replaceSemesterSubject(list, "a", graded);
    expect(next[0].subjects).toEqual([graded]);
    expect(next[1].subjects).toEqual([subject]);
    expect(list[0].subjects).toEqual([subject]);
  });
});

describe("adding and removing subjects in a saved semester", () => {
  const subj = (id: string) => ({ id, code: id.toUpperCase(), title: `Subject ${id}`, grade: 1.5, units: 3 });
  const list = () => [
    { ...sem("a", "First", "2025-2026"), subjects: [subj("x"), subj("y"), subj("z")] },
    { ...sem("b", "Second", "2025-2026"), subjects: [subj("w")] },
  ];

  it("adds to the end of one semester only", () => {
    const before = list();
    const next = addSemesterSubject(before, "a", subj("new"));
    expect(next[0].subjects.map((s) => s.id)).toEqual(["x", "y", "z", "new"]);
    expect(next[1]).toBe(before[1]);
    expect(before[0].subjects).toHaveLength(3);
  });

  it("removes one subject, but never a semester's last", () => {
    const next = removeSemesterSubject(list(), "a", "y");
    expect(next[0].subjects.map((s) => s.id)).toEqual(["x", "z"]);
    expect(removeSemesterSubject(list(), "b", "w")[1].subjects.map((s) => s.id)).toEqual(["w"]);
  });

  it("restores a removed subject at its old place, once", () => {
    const removed = removeSemesterSubject(list(), "a", "y");
    const restored = restoreSemesterSubject(removed, "a", subj("y"), 1);
    expect(restored[0].subjects.map((s) => s.id)).toEqual(["x", "y", "z"]);
    expect(restoreSemesterSubject(restored, "a", subj("y"), 1)[0].subjects).toHaveLength(3);
    expect(restoreSemesterSubject(removed, "a", subj("y"), 99)[0].subjects.map((s) => s.id)).toEqual(["x", "z", "y"]);
  });
});

describe("isDuplicateTerm", () => {
  it("detects an existing term + year, ignoring the semester being edited", () => {
    expect(isDuplicateTerm(semesters, "First", "2024-2025")).toBe(true);
    expect(isDuplicateTerm(semesters, "First", "2024-2025", "a")).toBe(false);
    expect(isDuplicateTerm(semesters, "Third", "2025-2026")).toBe(false);
  });
});
