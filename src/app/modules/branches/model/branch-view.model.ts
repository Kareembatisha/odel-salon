import { BranchDayOfWeek } from "./branch.model";

// ============================================================
// Branch form ⇄ API mapping
// ============================================================

/** Shape of `form.getRawValue()` for the form built by `createBranchForm`. */
export interface BranchFormValue {
  basicInfo: {
    nameAr: string;
    nameEn: string;
    address: string;
    phone: string;
    mapUrl: string;
  };
  payment: {
    instaPayAccount: string;
    walletNumber: string;
  };
  bookingTypes: {
    allowsRegular: boolean;
    allowsVip: boolean;
    allowsHome: boolean;
  };
  workingHours: Array<{
    dayOfWeek: BranchDayOfWeek;
    isOpen: boolean;
    openTime: string | null;
    closeTime: string | null;
  }>;
}

/**
 * Where the branch is right now, read from its working hours on the Cairo clock:
 *  - `open`    until `time` (HH:mm);
 *  - `closed`  and opens today at `time` (null when today's hours are over);
 *  - `dayOff`  today is a day off.
 * An overnight shift (closes after midnight) counts for the day it started on.
 */
export type BranchOpenState =
  | { status: "open"; time: string }
  | { status: "closed"; time: string | null }
  | { status: "dayOff"; time: null };
