import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from "@angular/core";
import { TranslateModule, TranslateService } from "@ngx-translate/core";

import { LanguageService } from "@core/services/language.service";
import { DetailsSectionComponent } from "@shared/components/details-section/details-section.component";
import { FailedStateComponent } from "@shared/components/failed-state/failed-state.component";
import { RichTextEditorComponent } from "@shared/components/rich-text-editor/rich-text-editor.component";
import { SkeletonComponent } from "@shared/components/skeleton/skeleton.component";
import { SettingsPoliciesService } from "../../service/settings-policies.service";
import { PolicyField } from "../../utils/settings-policies.util";

/**
 * Settings → Terms & privacy: the Terms and the Privacy policy, each written in English and in
 * Arabic with a rich-text editor (four editors). Customers read them in the app, in their language.
 *
 * Reads on first open, not with the page; the edits live in {@link SettingsPoliciesService}, so
 * switching to the other tab and back keeps them. Without `Setting.Edit` the editors are read-only.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-settings-policies-tab",
  standalone: true,
  imports: [
    TranslateModule,
    DetailsSectionComponent,
    FailedStateComponent,
    RichTextEditorComponent,
    SkeletonComponent,
  ],
  templateUrl: "./policies-tab.html",
  styleUrl: "./policies-tab.scss",
})
export class SettingsPoliciesTab implements OnInit {
  private readonly service = inject(SettingsPoliciesService);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);

  protected readonly state = this.service.loadState;
  protected readonly draft = this.service.draft;
  protected readonly version = this.service.readVersion;
  protected readonly readOnly = computed(() => !this.service.canEdit());

  ngOnInit(): void {
    // the first open reads; coming back to the tab keeps what is on screen (and any unsaved edits)
    if (!this.service.draft()) this.load();
  }

  protected load(): void {
    this.service.load().subscribe();
  }

  protected set(field: PolicyField, html: string): void {
    this.service.update(field, html);
  }

  /** The text of a document's problem, or "" (ours are keys, the server's come as text). */
  protected problem(field: PolicyField): string {
    this.language.currentLang(); // re-translate when the language changes
    const e = this.service.errors()[field];
    if (!e) return "";
    return "text" in e ? e.text : this.translate.instant(`SETTINGS.ERRORS.${e.key}`, e.params);
  }

  protected label(documentKey: "TERMS" | "PRIVACY", lang: "EN" | "AR"): string {
    this.language.currentLang();
    return this.translate.instant("SETTINGS.POLICIES.EDITOR_LABEL", {
      document: this.translate.instant(`SETTINGS.POLICIES.${documentKey}`),
      language: this.translate.instant(`SETTINGS.POLICIES.${lang}`),
    });
  }

  protected placeholder(documentKey: "TERMS" | "PRIVACY"): string {
    this.language.currentLang();
    return this.translate.instant(`SETTINGS.POLICIES.PLACEHOLDER_${documentKey}`);
  }
}
