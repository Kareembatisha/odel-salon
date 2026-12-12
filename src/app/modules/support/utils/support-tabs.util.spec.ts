import { describe, expect, it } from "vitest";

import { SupportMessageStatus } from "../model/support.model";
import { readSupportSummary, supportTabStatus } from "./support-tabs.util";

describe("support tabs util", () => {
  it("maps a tab to the status the API filters on (All = no filter)", () => {
    expect(supportTabStatus("all")).toBeUndefined();
    expect(supportTabStatus("new")).toBe(SupportMessageStatus.New);
    expect(supportTabStatus("handled")).toBe(SupportMessageStatus.Handled);
  });

  it("reads the counts from the meta, and 0 for anything missing", () => {
    const meta = {
      currentPage: 1,
      pageSize: 20,
      totalPages: 1,
      totalCount: 2,
      hasPreviousPage: false,
      hasNextPage: false,
    };
    expect(
      readSupportSummary({ ...meta, additionalData: { newCount: 3, handledCount: 5 } }),
    ).toEqual({ newCount: 3, handledCount: 5 });
    expect(readSupportSummary({ ...meta, additionalData: { newCount: "x" } })).toEqual({
      newCount: 0,
      handledCount: 0,
    });
    expect(readSupportSummary(null)).toEqual({ newCount: 0, handledCount: 0 });
  });
});
