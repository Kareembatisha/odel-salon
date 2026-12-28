import { toWesternDigits } from "@shared/utils/digits.util";

/** What the box holds → the number it stands for (an emptied box is NaN, which the check rejects). */
export const parseNumberText = (text: string): number => {
  const typed = toWesternDigits(text).replace("\u066b", ".").trim();
  return typed === "" ? NaN : Number(typed);
};
