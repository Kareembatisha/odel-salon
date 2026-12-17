import { describe, expect, it } from "vitest";

import { buildNotificationsParams } from "./notification-query";

describe("buildNotificationsParams", () => {
  it("sends paging, branch and unreadOnly", () => {
    const p = buildNotificationsParams({
      pageNumber: 2,
      pageSize: 10,
      branchId: 3,
      unreadOnly: true,
    });

    expect(p.get("pageNumber")).toBe("2");
    expect(p.get("pageSize")).toBe("10");
    expect(p.get("branchId")).toBe("3");
    expect(p.get("unreadOnly")).toBe("true");
  });

  it("omits unset branch and unreadOnly", () => {
    const p = buildNotificationsParams({ pageNumber: 1, pageSize: 20 });

    expect(p.keys().sort()).toEqual(["pageNumber", "pageSize"]);
  });
});
