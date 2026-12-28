import { afterEach, describe, expect, it } from "vitest";

import { defaultBranch, readLastBranch, writeLastBranch } from "./branch-choice.util";

describe("branch choice", () => {
  afterEach(() => localStorage.removeItem("odl.lastBranchId"));

  it("defaults to the oldest visible branch, never a hidden one while another exists", () => {
    const list = [
      { id: 14, isVisible: false },
      { id: 3, isVisible: true },
      { id: 1, isVisible: false },
    ];
    expect(defaultBranch(list)?.id).toBe(3);
    expect(defaultBranch([{ id: 14, isVisible: false }])?.id).toBe(14);
  });

  it("remembers the picked branch", () => {
    expect(readLastBranch()).toBeNull();
    writeLastBranch(2);
    expect(readLastBranch()).toBe(2);
  });
});
