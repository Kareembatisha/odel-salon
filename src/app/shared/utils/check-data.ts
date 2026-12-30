import { map, OperatorFunction } from "rxjs";
import * as z from "zod/mini";

import { ApiResponse } from "@shared/model/api_response.model";

/** A list with the same fault on every row would otherwise fill the console. */
const MAX_PROBLEMS = 5;

/**
 * Runtime shape check for data that comes from outside the app (API, storage).
 *
 * Warn only: it never changes the data and never throws, so a mismatch is
 * visible in the console without breaking any screen. It reads as one line,
 * e.g. `[shape] login → user.email: expected string`: the field and what was
 * expected, never the value, so tokens are not logged.
 */
export function checkShape(schema: z.ZodMiniType, data: unknown, label: string): void {
  const result = schema.safeParse(data);
  if (result.success) return;

  const problems = result.error.issues.map((issue) => {
    const field = issue.path.join(".") || "(whole value)";
    const reason = "expected" in issue ? `expected ${issue.expected}` : issue.code;
    return `${field}: ${reason}`;
  });
  const hidden = problems.length - MAX_PROBLEMS;
  const more = hidden > 0 ? ` (+${hidden} more)` : "";
  console.warn(`[shape] ${label} → ${problems.slice(0, MAX_PROBLEMS).join(", ")}${more}`);
}

/** {@link checkShape} on the `data` of a successful API response. */
export function checkData<T>(
  schema: z.ZodMiniType<T>,
  label: string,
): OperatorFunction<ApiResponse<unknown>, ApiResponse<T>> {
  return map((res) => {
    if (res.status) checkShape(schema, res.data, label);
    return res as ApiResponse<T>;
  });
}
