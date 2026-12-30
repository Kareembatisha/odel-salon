import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  forwardRef,
  input,
  signal,
  viewChild,
} from "@angular/core";
import { toWesternDigits } from "../../utils/digits.util";
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from "@angular/forms";
import { TranslateModule } from "@ngx-translate/core";

export type InputType = "text" | "email" | "password" | "tel" | "number" | "time" | "date" | "url";

/**
 * FloatLabelInput — the text field of the design system (ControlValueAccessor).
 *
 * The label sits inside the field and lifts to the top edge when focused or
 * filled; the error message (translation key) renders below the box.
 *
 *   <app-float-label-input
 *     label="AUTH.EMAIL_LABEL" type="email" iconLeft="pi pi-envelope"
 *     [errorMessage]="ctrl.touched && ctrl.hasError('required') ? 'AUTH.EMAIL_REQUIRED' : ''"
 *     formControlName="email" />
 */
@Component({
  selector: "app-float-label-input",
  standalone: true,
  imports: [TranslateModule],
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => FloatLabelInput), multi: true },
  ],
  templateUrl: "./float-label-input.html",
  styleUrl: "./float-label-input.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FloatLabelInput implements ControlValueAccessor {
  label = input.required<string>();
  type = input<InputType>("text");
  iconLeft = input<string>("");
  errorMessage = input<string>("");
  hint = input<string>("");
  /** A unit shown at the end of the box ("min", "%", "EGP paid"). Already translated. */
  suffix = input<string>("");
  autocomplete = input<string>("off");
  /** Force left-to-right text direction (phone numbers, URLs, times, dates) even inside an RTL page. */
  ltr = input<boolean>(false);
  /** Earliest / latest value of a `date` field (`yyyy-MM-dd`) — the native picker greys out the rest. */
  min = input<string>("");
  max = input<string>("");

  private readonly inputEl = viewChild<ElementRef<HTMLInputElement>>("field");

  protected value = signal("");
  protected isFocused = signal(false);
  protected showPassword = signal(false);
  protected isDisabled = signal(false);

  /** A time / date field always shows its native mask ("--:--", "dd/mm/yyyy"), so its label must stay lifted. */
  protected isFloated = computed(
    () =>
      this.isFocused() ||
      this.value().length > 0 ||
      this.type() === "time" ||
      this.type() === "date",
  );
  /**
   * A `number` field is drawn as text: the browser's own number box drops Arabic digits before
   * anything can read them. The digits are converted on the way in instead.
   */
  protected resolvedType = computed<InputType>(() => {
    if (this.type() === "number") return "text";
    return this.type() === "password" && this.showPassword() ? "text" : this.type();
  });

  private western(raw: string): string {
    if (this.type() === "number") return toWesternDigits(raw).replace("\u066b", ".");
    return this.type() === "tel" ? toWesternDigits(raw) : raw;
  }

  private _onChange: (v: string) => void = () => {};
  private _onTouched: () => void = () => {};

  writeValue(val: string): void {
    this.value.set(val ?? "");
  }
  registerOnChange(fn: (v: string) => void): void {
    this._onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this._onTouched = fn;
  }
  setDisabledState(disabled: boolean): void {
    this.isDisabled.set(disabled);
  }

  protected onInput(e: Event): void {
    const field = e.target as HTMLInputElement;
    const val = this.western(field.value);
    if (field.value !== val) field.value = val;
    this.value.set(val);
    this._onChange(val);
  }
  /** Chrome autofills the input without firing `(input)`; the CSS triggers this instead. */
  protected onAutofillAnimation(event: AnimationEvent): void {
    if (event.animationName !== "odl-autofill-detect") return;
    const val = this.inputEl()?.nativeElement.value ?? "";
    if (val === this.value()) return;
    this.value.set(val);
    this._onChange(val);
  }

  protected onFocus(): void {
    this.isFocused.set(true);
  }
  protected onBlur(): void {
    this.isFocused.set(false);
    this._onTouched();
  }
  protected togglePassword(): void {
    this.showPassword.update((v) => !v);
  }
  /** Clicking anywhere in the box (icon, padding) focuses the input. */
  protected focusInput(): void {
    this.inputEl()?.nativeElement.focus();
  }
}
