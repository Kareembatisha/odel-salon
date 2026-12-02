import { describe, expect, it } from "vitest";

import {
  buildPoliciesSeed,
  buildSettingsSeed,
  isEmptyPolicyHtml,
  sanitizePolicyHtml,
} from "./mock-settings";
import { validateSettings } from "@modules/settings/utils/settings-validation.util";
import { toDraft } from "@modules/settings/utils/settings-payload.util";

describe("mock settings seed", () => {
  it("is accepted by the same rules the server applies", () => {
    const s = buildSettingsSeed();

    expect(validateSettings(toDraft(s), s.cancellationCutoffMinutes)).toEqual({});
  });

  it("starts with the privacy policy in Arabic not written yet", () => {
    expect(buildPoliciesSeed().privacyPolicyAr).toBeNull();
  });
});

describe("sanitizePolicyHtml", () => {
  it("removes scripts, iframes and event attributes", () => {
    expect(
      sanitizePolicyHtml('<p onclick="a()">x</p><script>1</script><iframe src="//e"></iframe>'),
    ).toBe("<p>x</p>");
  });

  it("removes javascript: and data: links but keeps https ones", () => {
    const out = sanitizePolicyHtml(
      '<a href="javascript:x()">a</a><a href="data:text/html,1">b</a><a href="https://odel.com">c</a>',
    );

    expect(out).not.toMatch(/javascript:|data:/);
    expect(out).toContain('href="https://odel.com"');
  });

  it("keeps formatting: headings, bold, lists, tables, dir and style", () => {
    const html =
      '<h2 dir="rtl">ع</h2><ul><li><b>a</b></li></ul><table><tr><td style="color:red">1</td></tr></table>';

    expect(sanitizePolicyHtml(html)).toBe(html);
  });
});

describe("isEmptyPolicyHtml", () => {
  it("is true for an editor left empty", () => {
    for (const html of ["", "  ", "<p><br></p>", "<p>&nbsp;</p>", "<p> </p><p><br/></p>"]) {
      expect(isEmptyPolicyHtml(html)).toBe(true);
    }
  });

  it("is false for text or an image", () => {
    expect(isEmptyPolicyHtml("<p>Hi</p>")).toBe(false);
    expect(isEmptyPolicyHtml('<p><img src="https://x/y.png"></p>')).toBe(false);
  });
});
