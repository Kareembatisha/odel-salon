import { ApiErrors } from "@shared/model/api_response.model";

/** `{ "Social.Instagram": "Must be a valid http(s) URL" }` → text per field (an array keeps its first text). */
export function textsOf(errors: ApiErrors | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [field, value] of Object.entries(errors ?? {})) {
    const text = Array.isArray(value) ? value[0] : value;
    if (typeof text === "string" && text) out[field] = text;
  }
  return out;
}
