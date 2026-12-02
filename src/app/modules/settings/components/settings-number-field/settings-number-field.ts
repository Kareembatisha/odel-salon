import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { TranslateService } from "@ngx-translate/core";

import { LanguageService } from "@core/services/language.service";
import { FloatLabelInput } from "@shared/components/float-label-input/float-label-input";
import { SettingsFormError } from "../../service/settings.service";

/** What the box holds → the number it stands for (an emptied box is NaN, which the check rejects). */
const parse = (text: string): number => (text.trim() === "" ? NaN : Number(text));

/**
 * One number of the Settings page: a floating-label box with a unit at its end, a hint and the
 * field's problem. Numbers go in and out (not text): an emptied box is `NaN`, so the page's own
 * check reports it instead of a silent 0.
 *
 *   <app-settings-number-field label="SETTINGS.BOOKING.SLOT" suffix="min" [value]="d.slotMinutes"
 *     [error]="errors()['slotMinutes']" (valueChange)="set($event)" />
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-settings-number-field",
  standalone: true,
  imports: [FormsModule, FloatLabelInput],
  template: `
    <app-float-label-input
      type="number"
      [label]="label()"
      [suffix]="suffix()"
      [hint]="hint()"
      [errorMessage]="message()"
      [ngModel]="text()"
      [disabled]="disabled()"
      (ngModelChange)="onText($event)"
    />
  `,
  styles: [":host { display: block; min-width: 0; }"],
})
export class SettingsNumberFieldComponent {
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);

  /** Translation key of the label. */
  readonly label = input.required<string>();
  readonly value = input.required<number>();
  /** The unit at the end of the box, already translated. */
  readonly suffix = input<string>("");
  /** Already translated (examples carry numbers). */
  readonly hint = input<string>("");
  readonly error = input<SettingsFormError | undefined>(undefined);
  readonly disabled = input<boolean>(false);

  readonly valueChange = output<number>();

  protected readonly text = signal("");

  /** The problem in words: ours are keys under `SETTINGS.ERRORS`, the server's come as text. */
  protected readonly message = computed(() => {
    this.language.currentLang(); // re-translate when the language changes
    const e = this.error();
    if (!e) return "";
    return "text" in e ? e.text : this.translate.instant(`SETTINGS.ERRORS.${e.key}`, e.params);
  });

  constructor() {
    // An outside change (Discard, a re-read after saving) replaces what the box shows; typing doesn't.
    effect(() => {
      const v = this.value();
      untracked(() => {
        if (!Object.is(parse(this.text()), v)) this.text.set(Number.isNaN(v) ? "" : String(v));
      });
    });
  }

  protected onText(text: string): void {
    this.text.set(text ?? "");
    this.valueChange.emit(parse(this.text()));
  }
}
