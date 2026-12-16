import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from "@angular/core";

import { AppButtonComponent } from "@shared/components/app-button/app-button.component";
import { FocusTrapDirective } from "@shared/directives/focus-trap.directive";

/**
 * Asks for the OPTIONAL internal note when reviews are hidden — only staff see it; the customer is
 * never told.
 *
 *   <app-hide-dialog [isOpen]="open" [maxLength]="500" title="…" … (confirm)="hide($event)" (cancel)="open = false" />
 *
 * Texts are already translated by the caller (i18n-agnostic, like `app-confirm-modal`). The note is
 * trimmed and may be empty (emitted as ''). The text box stops at `maxLength` (typing and
 * pasting) and shows a live counter. It starts empty every time it opens. Escape / backdrop
 * cancel; while `busy` the confirm button spins and a second submit is ignored.
 */
@Component({
  selector: "app-hide-dialog",
  standalone: true,
  imports: [AppButtonComponent, FocusTrapDirective],
  template: `
    @if (isOpen()) {
      <div class="backdrop" animate.leave="odl-leave-overlay" role="presentation" (click)="onBackdrop($event)">
        <div
          class="dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hide-title"
          aria-describedby="hide-hint"
          appFocusTrap
          appFocusTrapInitial="textarea"
          (appFocusTrapEscape)="cancel.emit()"
        >
          <span class="dialog__icon" aria-hidden="true"><i class="pi pi-eye-slash"></i></span>
          <h2 id="hide-title" class="dialog__title">{{ title() }}</h2>
          <p id="hide-hint" class="dialog__hint">{{ hint() }}</p>

          <label class="field">
            <span class="field__label">{{ label() }}</span>
            <textarea
              class="field__input"
              rows="4"
              [value]="reason()"
              [placeholder]="placeholder()"
              [attr.maxlength]="maxLength()"
              aria-describedby="hide-counter"
              (input)="onInput($event)"
            ></textarea>
          </label>

          <div class="dialog__meta">
            <span id="hide-counter" class="dialog__counter u-num">{{ counter() }}</span>
          </div>

          <div class="dialog__actions">
            <app-button variant="secondary" (clicked)="cancel.emit()">{{ cancelLabel() }}</app-button>
            <app-button variant="primary" [loading]="busy()" (clicked)="submit()">{{ confirmLabel() }}</app-button>
          </div>
        </div>
      </div>
    }
  `,
  styleUrl: "./hide-dialog.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HideDialogComponent {
  readonly isOpen = input<boolean>(false);
  readonly title = input<string>("");
  /** What happens next — "The review leaves the app's averages…". */
  readonly hint = input<string>("");
  readonly label = input<string>("");
  readonly placeholder = input<string>("");
  readonly confirmLabel = input<string>("");
  readonly cancelLabel = input<string>("");
  readonly maxLength = input<number>(500);
  readonly busy = input<boolean>(false);

  /** The trimmed note — empty when none was written. */
  readonly confirm = output<string>();
  readonly cancel = output<void>();

  protected readonly reason = signal("");

  protected readonly counter = computed(() => `${this.reason().length}/${this.maxLength()}`);

  constructor() {
    // A note written for one review must never carry over to the next one.
    effect(() => {
      if (this.isOpen()) this.reason.set("");
    });
  }

  protected onInput(event: Event): void {
    this.reason.set((event.target as HTMLTextAreaElement).value);
  }

  protected submit(): void {
    if (this.busy()) return;
    this.confirm.emit(this.reason().trim());
  }

  protected onBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.cancel.emit();
  }
}
