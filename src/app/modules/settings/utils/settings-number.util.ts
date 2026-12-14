/** What the box holds → the number it stands for (an emptied box is NaN, which the check rejects). */
export const parseNumberText = (text: string): number => (text.trim() === "" ? NaN : Number(text));
