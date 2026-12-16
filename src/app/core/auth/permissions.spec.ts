import { describe, expect, it } from "vitest";
import { ALL_PERMISSIONS, PERMISSIONS, PERMISSION_MODULES } from "./permissions";

describe("permission catalog", () => {
  it("builds Resource.Action strings", () => {
    expect(PERMISSIONS.Branch.Create).toBe("Branch.Create");
    expect(PERMISSIONS.User.View).toBe("User.View");
  });

  it("lists every permission exactly once", () => {
    expect(new Set(ALL_PERMISSIONS).size).toBe(ALL_PERMISSIONS.length);
  });

  it("has the Barber.Attendance permission used by the attendance sheet", () => {
    expect(PERMISSIONS.Barber.Attendance).toBe("Barber.Attendance");
    expect(ALL_PERMISSIONS).toContain("Barber.Attendance");
  });

  it("shows Attendance as an action of the Barber module in the role permission matrix", () => {
    const barber = PERMISSION_MODULES.find((m) => m.module === "Barber");
    expect(barber?.actions).toContain("Attendance");
  });

  it("has the booking permissions of the Admin Bookings contract", () => {
    expect(PERMISSIONS.Booking.View).toBe("Booking.View");
    expect(PERMISSIONS.Booking.Review).toBe("Booking.Review");
    expect(PERMISSIONS.Booking.Manage).toBe("Booking.Manage");
    expect(ALL_PERMISSIONS).toEqual(
      expect.arrayContaining(["Booking.View", "Booking.Review", "Booking.Manage"]),
    );
  });

  it("lists View first in the Booking module of the role matrix", () => {
    const booking = PERMISSION_MODULES.find((m) => m.module === "Booking");
    expect(booking?.actions[0]).toBe("View");
    expect(booking?.actions).toEqual(expect.arrayContaining(["Review", "Manage"]));
  });

  it("matches the backend-approved permission list (no Session/Availability/Points/Booking.Cancel/Report.Export)", () => {
    expect(ALL_PERMISSIONS).not.toContain("Booking.Cancel");
    expect(ALL_PERMISSIONS).not.toContain("Report.Export");
    expect(PERMISSION_MODULES.map((m) => m.module)).not.toEqual(
      expect.arrayContaining(["Session", "Availability", "Points"]),
    );
  });
});
