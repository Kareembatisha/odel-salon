/**
 * Western digits of a text: Arabic-Indic (٠-٩) and Persian (۰-۹) digits — what an Arabic keyboard
 * types — are converted, every other character (spaces, dashes, letters) is dropped.
 */
export function digitsOf(text: string): string {
  return text
    .replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .replace(/\D/g, "");
}
