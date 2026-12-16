/**
 * Pure helpers behind [odlCountUp]. A displayed value is usually a *formatted string* ("EGP 12,450.50",
 * "٣٬٢٥٠", "92%"), so instead of re-formatting numbers (and risking a different format than the rest of
 * the app) we keep the final string as the template and only swap its digits: prefix, suffix, digit
 * script and separator positions all stay exactly as the formatter produced them.
 */

export interface NumericTemplate {
  /** Text before the number. */
  prefix: string;
  /** Text after the number. */
  suffix: string;
  /** The number as an integer in its smallest unit (decimal separator ignored). */
  value: number;
  /** Separators in the final text: how many digits sit to their right, and the character. */
  separators: { digitsRight: number; char: string }[];
  /** Digits shown at minimum, so "0.50" never collapses to ".5" while counting. */
  minDigits: number;
  /** Zero digit of the script in use ("0", "٠" or "۰"). */
  zero: string;
}

const DIGIT = "0-9\\u0660-\\u0669\\u06F0-\\u06F9";
const SEPARATORS = ".,\\u066B\\u066C\\u060C";
const TOKEN = new RegExp(`[${DIGIT}]+(?:[${SEPARATORS}][${DIGIT}]+)*`, "g");

function zeroOf(ch: string): string {
  const c = ch.charCodeAt(0);
  if (c >= 0x0660 && c <= 0x0669) return "\u0660";
  if (c >= 0x06f0 && c <= 0x06f9) return "\u06F0";
  return "0";
}

function toAscii(ch: string): number {
  const c = ch.charCodeAt(0);
  if (c >= 0x0660 && c <= 0x0669) return c - 0x0660;
  if (c >= 0x06f0 && c <= 0x06f9) return c - 0x06f0;
  return c - 0x30;
}

/**
 * Splits a display string around its single number. Returns null when there is no number or more than
 * one ("09:30", "5 / 8", "12/05"): those are not counted up, they just appear.
 */
export function parseNumeric(text: string): NumericTemplate | null {
  const matches = [...text.matchAll(TOKEN)];
  if (matches.length !== 1) return null;
  const m = matches[0];
  const token = m[0];
  const index = m.index ?? 0;

  const separators: NumericTemplate["separators"] = [];
  let digitsSeen = 0;
  let value = 0;
  const chars = [...token];
  const total = chars.filter((c) => !new RegExp(`[${SEPARATORS}]`).test(c)).length;
  for (const ch of chars) {
    if (new RegExp(`[${SEPARATORS}]`).test(ch)) {
      separators.push({ digitsRight: total - digitsSeen, char: ch });
    } else {
      value = value * 10 + toAscii(ch);
      digitsSeen++;
    }
  }
  if (!Number.isSafeInteger(value)) return null;

  // A trailing run that is not exactly 3 digits after the last separator is a decimal part.
  const last = separators[separators.length - 1];
  const minDigits = last && last.digitsRight !== 3 ? last.digitsRight + 1 : 1;

  return {
    prefix: text.slice(0, index),
    suffix: text.slice(index + token.length),
    value,
    separators,
    minDigits,
    zero: zeroOf(token[0]),
  };
}

/** Builds the display string for an intermediate value, in the template's own format. */
export function renderNumeric(t: NumericTemplate, value: number): string {
  let digits = String(Math.max(0, Math.round(value)));
  if (digits.length < t.minDigits) digits = digits.padStart(t.minDigits, "0");
  const zeroCode = t.zero.charCodeAt(0);
  const len = digits.length;
  let out = "";
  for (let i = 0; i < len; i++) {
    out += String.fromCharCode(zeroCode + (digits.charCodeAt(i) - 0x30));
    const digitsRight = len - 1 - i;
    if (digitsRight > 0) {
      const sep = t.separators.find((s) => s.digitsRight === digitsRight);
      if (sep) out += sep.char;
    }
  }
  return t.prefix + out + t.suffix;
}

/** Fast start, long soft landing (ease-out-expo). */
export function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}
