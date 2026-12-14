import { ApiErrors } from "@shared/model/api_response.model";

/** The server's errors as one text per field (a framework may send a list of messages). */
export function textsOf(errors: ApiErrors | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [field, value] of Object.entries(errors ?? {})) {
    out[field] = Array.isArray(value) ? value[0] : value;
  }
  return out;
}
