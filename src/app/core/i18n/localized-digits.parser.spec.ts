import { LocalizedDigitsParser } from "./localized-digits.parser";

describe("LocalizedDigitsParser", () => {
  const parser = new LocalizedDigitsParser();
  const run = () => parser.interpolate("{{count}} / {{name}}", { count: 1005, name: "OD-12" });

  afterEach(() => document.documentElement.removeAttribute("lang"));

  it("writes numbers in Arabic digits on an Arabic page, and leaves text alone", () => {
    document.documentElement.lang = "ar";
    expect(run()).toBe("١٠٠٥ / OD-12");
  });

  it("keeps the numbers as they are otherwise", () => {
    document.documentElement.lang = "en";
    expect(run()).toBe("1005 / OD-12");
  });
});
