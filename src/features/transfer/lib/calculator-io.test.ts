import { describe, expect, it } from "vitest";

import {
  isValidSemester,
  isValidSubject,
  parseCalculatorImport,
} from "@/features/transfer/lib/calculator-io";

const subject = { id: "1", code: "MATH101", title: "Calculus", grade: 1.25, units: 3 };
const semester = { id: "s", schoolYear: "2025-2026", semester: "First", subjects: [subject] };

describe("isValidSubject / isValidSemester", () => {
  it("accepts well-formed records", () => {
    expect(isValidSubject(subject)).toBe(true);
    expect(isValidSemester(semester)).toBe(true);
  });

  it("accepts the optional excluded flag and INC/DRP/W/IP marks", () => {
    expect(isValidSubject({ ...subject, excluded: true })).toBe(true);
    expect(isValidSubject({ ...subject, mark: "INC" })).toBe(true);
    expect(isValidSubject({ ...subject, mark: "IP" })).toBe(true);
    expect(isValidSubject({ ...subject, mark: "PASS" })).toBe(false);
    expect(isValidSubject({ ...subject, excluded: "yes" })).toBe(false);
  });

  it("rejects missing or mistyped fields", () => {
    expect(isValidSubject(null)).toBe(false);
    expect(isValidSubject({ ...subject, grade: "1.25" })).toBe(false);
    expect(isValidSubject({ ...subject, id: undefined })).toBe(false);
    expect(isValidSemester({ ...semester, subjects: [{ ...subject, units: null }] })).toBe(false);
    expect(isValidSemester({ ...semester, subjects: "nope" })).toBe(false);
  });

  it("checks grade and unit ranges", () => {
    expect(isValidSubject({ ...subject, grade: 0 })).toBe(false);
    expect(isValidSubject({ ...subject, grade: 0.99 })).toBe(false);
    expect(isValidSubject({ ...subject, grade: 5.01 })).toBe(false);
    expect(isValidSubject({ ...subject, grade: 1.3 })).toBe(true);
    expect(isValidSubject({ ...subject, units: 0 })).toBe(false);
    expect(isValidSubject({ ...subject, units: -3 })).toBe(false);
    expect(isValidSubject({ ...subject, units: 11 })).toBe(false);
    expect(isValidSubject({ ...subject, units: 1.5 })).toBe(true);
  });

  it("lets marked subjects store 0 and excluded ones 0 to 5", () => {
    expect(isValidSubject({ ...subject, mark: "W", grade: 0 })).toBe(true);
    expect(isValidSubject({ ...subject, excluded: true, grade: 0 })).toBe(true);
    expect(isValidSubject({ ...subject, excluded: true, grade: 6 })).toBe(false);
  });
});

describe("parseCalculatorImport", () => {
  it("returns a normalized state", () => {
    const parsed = parseCalculatorImport({ subjects: [subject], semesters: [semester], autosave: false });
    expect(parsed).toEqual({ subjects: [subject], semesters: [semester], autosave: false });
  });

  it("defaults autosave to true for older exports", () => {
    expect(parseCalculatorImport({ subjects: [], semesters: [] }).autosave).toBe(true);
  });

  it("still imports an older backup, keeping only known keys", () => {
    const old = {
      subjects: [{ ...subject, excluded: false, mark: null, color: "red" }],
      semesters: [{ ...semester, semester: "1st Sem", schoolYear: "2019-20", note: "x" }],
    };
    const parsed = parseCalculatorImport(old);
    expect(parsed.subjects).toEqual([subject]);
    expect(parsed.semesters[0]).toEqual({ ...semester, semester: "1st Sem", schoolYear: "2019-20" });
  });

  it("cleans and caps text instead of rejecting it", () => {
    const messy = { ...subject, code: "  <b>MATH​ 101</b> ", title: "x".repeat(300) };
    const [parsed] = parseCalculatorImport({ subjects: [messy], semesters: [] }).subjects;
    expect(parsed.code).toBe("bMATH 101/b");
    expect(parsed.title).toHaveLength(120);
  });

  it("throws user-facing messages for bad input", () => {
    expect(() => parseCalculatorImport(null)).toThrow("Invalid file structure.");
    expect(() => parseCalculatorImport({ semesters: [] })).toThrow("'subjects'");
    expect(() => parseCalculatorImport({ subjects: [] })).toThrow("'semesters'");
    expect(() => parseCalculatorImport({ subjects: [], semesters: [{}] })).toThrow("Semester 1 has an invalid id.");
  });

  it("names the item with the problem", () => {
    const bad = (s: object) => parseCalculatorImport({ subjects: [subject, s], semesters: [] });
    expect(() => bad({ ...subject, id: "2", grade: 9 })).toThrow("Subject 2 has an invalid grade.");
    expect(() => bad({ ...subject, id: "2", units: 0 })).toThrow("Subject 2 has invalid units.");
    expect(() => bad({ ...subject, id: "2", mark: "PASS" })).toThrow("Subject 2 has an unknown mark.");
    expect(() => bad({ ...subject, id: "2", title: 42 })).toThrow("Subject 2 has an invalid course title.");
    const nested = { ...semester, subjects: [subject, { ...subject, id: "2", grade: -1 }] };
    expect(() => parseCalculatorImport({ subjects: [], semesters: [nested] })).toThrow(
      "Subject 2 in semester 1 has an invalid grade.",
    );
  });

  it("checks term and school year text", () => {
    const withTerm = (patch: object) => parseCalculatorImport({ subjects: [], semesters: [{ ...semester, ...patch }] });
    expect(() => withTerm({ schoolYear: "  " })).toThrow("Semester 1 has an invalid school year.");
    expect(() => withTerm({ semester: "x".repeat(21) })).toThrow("Semester 1 has an invalid semester name.");
    expect(withTerm({ semester: "  Second​ " }).semesters[0].semester).toBe("Second");
  });

  it("rejects repeated ids", () => {
    expect(() => parseCalculatorImport({ subjects: [subject, subject], semesters: [] })).toThrow(
      "Subject 2 has the same id as an earlier one.",
    );
    expect(() => parseCalculatorImport({ subjects: [], semesters: [semester, semester] })).toThrow(
      "Semester 2 has the same id as an earlier one.",
    );
    const twice = { ...semester, subjects: [subject, subject] };
    expect(() => parseCalculatorImport({ subjects: [], semesters: [twice] })).toThrow("Subject 2 in semester 1");
  });

  it("caps the number of subjects and semesters", () => {
    const subjects = Array.from({ length: 501 }, (_, i) => ({ ...subject, id: String(i) }));
    expect(() => parseCalculatorImport({ subjects, semesters: [] })).toThrow("more than 500 subjects");
    const semesters = Array.from({ length: 101 }, (_, i) => ({ ...semester, id: String(i) }));
    expect(() => parseCalculatorImport({ subjects: [], semesters })).toThrow("more than 100 semesters");
  });
});
