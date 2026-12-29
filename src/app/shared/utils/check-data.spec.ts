import { firstValueFrom, of } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as z from "zod/mini";

import { ApiResponse } from "@shared/model/api_response.model";
import { checkData } from "./check-data";

const Schema = z.object({ permissions: z.array(z.string()) });

function response(data: unknown, status = true): ApiResponse<unknown> {
  return { status, statusCode: 200, message: "", errors: null, meta: null, data };
}

describe("checkData", () => {
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => vi.restoreAllMocks());

  const run = (res: ApiResponse<unknown>) =>
    firstValueFrom(of(res).pipe(checkData(Schema, "login")));

  it("stays quiet on a matching response", async () => {
    await run(response({ permissions: ["User.View"] }));
    expect(warn).not.toHaveBeenCalled();
  });

  it("warns on a mismatch and passes the response through untouched", async () => {
    const res = response({ permissions: "secret-value", extra: 1 });

    expect(await run(res)).toBe(res);
    expect(res.data).toEqual({ permissions: "secret-value", extra: 1 });
    expect(warn).toHaveBeenCalledOnce();
    // One line: where, which field, what was expected — never the value.
    expect(warn.mock.calls[0]).toEqual(["[shape] login → permissions: expected array"]);
  });

  it("does not check a failed response", async () => {
    await run(response(null, false));
    expect(warn).not.toHaveBeenCalled();
  });
});
