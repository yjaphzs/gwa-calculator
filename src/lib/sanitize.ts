// Text and number clean-up for every form and import. Text is cleaned, not
// banned: punctuation, accents (ñ) and emoji stay. What goes is what nobody
// types on purpose: control characters, invisible zero-width and bidi marks
// (used to spoof names), and the `<` `>` of markup.
//
// `functions/src/lib/clean-text.ts` is the server's copy of `cleanText`; keep
// the two in step.

/** Tabs and line breaks become a plain space instead of gluing words together. */
const SPACE_CONTROLS = /[\t\n\v\f\r]/g;
/** Control characters, zero-width and bidi marks, the BOM, and angle brackets. */
const INVISIBLE = /[\p{Cc}​‌‎‏‪-‮⁦-⁩﻿<>]/gu;
const ZERO_WIDTH_JOINER = "‍";
const VARIATION_SELECTOR = "️";
const EMOJI_PART = /[\p{Extended_Pictographic}\p{Emoji_Modifier}]/u;

/**
 * Drops zero-width joiners, except between two emoji, where they build one
 * picture (👨‍👩‍👧). Walks code points instead of using a lookbehind, which
 * older iPhones can't parse.
 */
function dropStrayJoiners(value: string): string {
  if (!value.includes(ZERO_WIDTH_JOINER)) return value;
  const chars = Array.from(value);
  return chars
    .filter((char, i) => {
      if (char !== ZERO_WIDTH_JOINER) return true;
      const before = chars[i - 1] === VARIATION_SELECTOR ? chars[i - 2] : chars[i - 1];
      return EMOJI_PART.test(before ?? "") && EMOJI_PART.test(chars[i + 1] ?? "");
    })
    .join("");
}

function stripInvisible(value: string): string {
  return dropStrayJoiners(value.replace(SPACE_CONTROLS, " ").replace(INVISIBLE, ""));
}

/** Cuts to `max` code points, so an emoji is never split in half. */
function capLength(value: string, max: number): string {
  const chars = Array.from(value);
  return chars.length > max ? chars.slice(0, max).join("") : value;
}

/**
 * For a text field's onChange: strips invisible characters and `<` `>`, then
 * caps the length. Doesn't trim, so typing a space between words still works.
 */
export function typingText(value: string, max: number): string {
  return capLength(stripInvisible(value), max);
}

/** For submit and import: `typingText`, plus runs of spaces collapsed and the ends trimmed. */
export function cleanText(value: string, max: number): string {
  const collapsed = stripInvisible(value).replace(/\s+/g, " ").trim();
  return capLength(collapsed, max).trimEnd();
}

/** For a whole-number field: digits only, at most `maxLen` of them. */
export function typingDigits(value: string, maxLen: number): string {
  return value.replace(/\D/g, "").slice(0, maxLen);
}

export interface DecimalShape {
  /** Most digits after the point. */
  decimals: number;
  /** Most digits before the point. */
  intDigits: number;
}

/**
 * For a decimal field: digits and the first point only, with both sides capped.
 * A paste of "₱1,234.567" with 2 decimals becomes "1234.56".
 */
export function typingDecimal(value: string, { decimals, intDigits }: DecimalShape): string {
  const kept = value.replace(/[^\d.]/g, "");
  const point = kept.indexOf(".");
  if (point === -1) return kept.slice(0, intDigits);
  const whole = kept.slice(0, point).slice(0, intDigits);
  if (decimals <= 0) return whole;
  const fraction = kept.slice(point + 1).replace(/\./g, "").slice(0, decimals);
  return `${whole}.${fraction}`;
}

/** Emails compare without case or surrounding spaces. */
export function cleanEmail(value: string): string {
  return value.trim().toLowerCase();
}
