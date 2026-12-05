import { z } from "zod";

import { MAX_LENGTH, MIN_PASSWORD } from "@/config/limits";

/** An email as every form takes it: trimmed, lowercased, and at most 254 characters. */
export const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Email is required.")
  .max(MAX_LENGTH.email, `Email addresses are at most ${MAX_LENGTH.email} characters.`)
  .email("Enter a valid email address.");

/**
 * A new password (register, reset, change). Signing in uses a plain required
 * string instead, with no cap, so an older, longer password still works.
 */
export const newPasswordField = z
  .string()
  .min(MIN_PASSWORD, `Use at least ${MIN_PASSWORD} characters.`)
  .max(MAX_LENGTH.password, `Use ${MAX_LENGTH.password} characters or fewer.`);
