// Text clean-up for anything a client sends that ends up shown to other people
// (barkada names, the leaderboard's school and program). The server copy of the
// app's `cleanText` in src/lib/sanitize.ts: keep the two in step.
//
// Text is cleaned, not banned: punctuation, accents (ñ) and emoji stay. Control
// characters, zero-width and bidi marks (used to spoof names) and `<` `>` go.

const SPACE_CONTROLS = /[\t\n\v\f\r]/g;
const INVISIBLE = /[\p{Cc}​‌‎‏‪-‮⁦-⁩﻿<>]/gu;
const ZERO_WIDTH_JOINER = "‍";
const VARIATION_SELECTOR = "️";
const EMOJI_PART = /[\p{Extended_Pictographic}\p{Emoji_Modifier}]/u;

/** Drops zero-width joiners, except between two emoji, where they build one picture. */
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

/**
 * Trimmed text with invisible characters and `<` `>` removed and runs of spaces
 * collapsed, cut to at most `max` characters (code points, so an emoji is never
 * split). Anything that isn't a string becomes "".
 */
export function cleanText(value: unknown, max = Number.POSITIVE_INFINITY): string {
  if (typeof value !== "string") return "";
  const text = dropStrayJoiners(value.replace(SPACE_CONTROLS, " ").replace(INVISIBLE, ""))
    .replace(/\s+/g, " ")
    .trim();
  const chars = Array.from(text);
  return chars.length > max ? chars.slice(0, max).join("").trimEnd() : text;
}
