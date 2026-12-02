import { ChangeDetectionStrategy, Component, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { LanguageService } from "@core/services/language.service";
import { AppButtonComponent } from "@shared/components/app-button/app-button.component";
import { DetailsSectionComponent } from "@shared/components/details-section/details-section.component";
import { FloatLabelInput } from "@shared/components/float-label-input/float-label-input";
import { CancelReasonDraft, SETTINGS_LIMITS } from "../../model/settings.model";
import { SettingsFormError, SettingsService } from "../../service/settings.service";
import { reasonNameError } from "../../utils/settings-validation.util";

/** The reason being added (`index` null) or edited, as typed so far. */
interface ReasonEditor {
  index: number | null;
  nameAr: string;
  nameEn: string;
}

const ITEM_ERROR = /^cancelReasons\[(\d+)\]\.(nameAr|nameEn)$/;

/**
 * Settings → Cancel reasons: the options the customer picks from when cancelling. The list order is
 * the order they are shown in. Reasons are added, renamed (both languages), moved and removed here;
 * a new one has no id until the page is saved. 1–10 reasons, names up to 50 characters, no two the
 * same.
 *
 * A chip opens its editor; "Add reason" opens an empty one. The editor checks the names as soon as
 * "Done" was tried once, and only then changes the draft. Problems the page's own check or the
 * server found on the list are spelled out under the chips.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-settings-cancel-reasons-card",
  standalone: true,
  imports: [
    TranslateModule,
    FormsModule,
    DetailsSectionComponent,
    FloatLabelInput,
    AppButtonComponent,
  ],
  templateUrl: "./cancel-reasons-card.html",
  styleUrl: "./cancel-reasons-card.scss",
})
export class SettingsCancelReasonsCard {
  private readonly service = inject(SettingsService);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);

  protected readonly draft = this.service.draft;
  protected readonly readOnly = computed(() => !this.service.canEdit());
  protected readonly limits = SETTINGS_LIMITS.cancelReasons;

  protected readonly editor = signal<ReasonEditor | null>(null);
  /** Set by the first "Done" with a problem: from then on the names are checked as they are typed. */
  private readonly tried = signal(false);

  private readonly reasons = computed(() => this.draft()?.cancelReasons ?? []);
  protected readonly atLimit = computed(() => this.reasons().length >= this.limits.maxCount);
  protected readonly canRemove = computed(() => this.reasons().length > this.limits.minCount);

  private t(key: string, params?: Record<string, unknown>): string {
    this.language.currentLang(); // re-translate when the language changes
    return this.translate.instant(key, params);
  }

  private messageOf(e: SettingsFormError): string {
    return "text" in e ? e.text : this.t(`SETTINGS.ERRORS.${e.key}`, e.params);
  }

  /** A chip shows the name in the language of the page (the other one if that is empty). */
  protected name(r: CancelReasonDraft): string {
    const ar = r.nameAr.trim();
    const en = r.nameEn.trim();
    return (this.language.currentLang() === "ar" ? ar || en : en || ar) || "…";
  }

  protected label(key: string, r: CancelReasonDraft): string {
    return this.t(key, { name: this.name(r) });
  }

  // ----- the editor -----

  protected readonly editorErrors = computed(() => {
    const e = this.editor();
    if (!e || !this.tried()) return { nameAr: "", nameEn: "" };
    const others = this.reasons().filter((_, i) => i !== e.index);
    const check = (name: string, list: string[]) => {
      const err = reasonNameError(name, list);
      return err ? this.messageOf(err) : "";
    };
    return {
      nameAr: check(
        e.nameAr,
        others.map((r) => r.nameAr),
      ),
      nameEn: check(
        e.nameEn,
        others.map((r) => r.nameEn),
      ),
    };
  });

  protected startAdd(): void {
    this.tried.set(false);
    this.editor.set({ index: null, nameAr: "", nameEn: "" });
  }

  protected startEdit(index: number): void {
    const r = this.reasons()[index];
    if (!r) return;
    this.tried.set(false);
    this.editor.set({ index, nameAr: r.nameAr, nameEn: r.nameEn });
  }

  protected setName(field: "nameAr" | "nameEn", value: string): void {
    const e = this.editor();
    if (e) this.editor.set({ ...e, [field]: value ?? "" });
  }

  protected cancelEdit(): void {
    this.editor.set(null);
    this.tried.set(false);
  }

  /** "Done": a clean pair of names goes into the draft (added at the end, or renamed in place). */
  protected confirm(): void {
    const e = this.editor();
    if (!e) return;
    this.tried.set(true);
    const problems = this.editorErrors();
    if (problems.nameAr || problems.nameEn) return;

    const item = { nameAr: e.nameAr.trim(), nameEn: e.nameEn.trim() };
    const list = this.reasons();
    this.service.update({
      cancelReasons:
        e.index === null
          ? [...list, { id: null, ...item }]
          : list.map((r, i) => (i === e.index ? { ...r, ...item } : r)),
    });
    this.cancelEdit();
  }

  // ----- the list -----

  protected remove(index: number): void {
    if (!this.canRemove()) return;
    this.service.update({ cancelReasons: this.reasons().filter((_, i) => i !== index) });
    this.cancelEdit();
  }

  /**
   * Moves the reason being edited one place earlier (-1) or later (+1): the list order is the order
   * customers see. The editor follows the reason, so it can be moved again at once.
   */
  protected moveEditing(by: -1 | 1): void {
    const e = this.editor();
    if (!e || e.index === null) return;
    const list = [...this.reasons()];
    const to = e.index + by;
    if (to < 0 || to >= list.length) return;
    [list[e.index], list[to]] = [list[to], list[e.index]];
    this.service.update({ cancelReasons: list });
    this.editor.set({ ...e, index: to });
  }

  // ----- problems from the page's own check or the server -----

  protected chipHasProblem(index: number): boolean {
    return Object.keys(this.service.errors()).some((k) => k.startsWith(`cancelReasons[${index}].`));
  }

  /** One sentence per problem found on the list: the list itself, or a name of one reason. */
  protected readonly problems = computed(() => {
    this.language.currentLang();
    const out: string[] = [];
    for (const [field, error] of Object.entries(this.service.errors())) {
      if (field === "cancelReasons") {
        out.push(this.messageOf(error));
        continue;
      }
      const m = ITEM_ERROR.exec(field);
      if (!m) continue;
      const i = Number(m[1]);
      const r = this.reasons()[i];
      out.push(
        this.t(
          m[2] === "nameAr"
            ? "SETTINGS.CANCEL_REASONS.PROBLEM_AR"
            : "SETTINGS.CANCEL_REASONS.PROBLEM_EN",
          {
            name: r ? this.name(r) : `#${i + 1}`,
            message: this.messageOf(error),
          },
        ),
      );
    }
    return out;
  });
}
