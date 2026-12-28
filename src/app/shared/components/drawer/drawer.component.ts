import { ChangeDetectionStrategy, Component, input, output, signal } from "@angular/core";
import { TranslatePipe } from "@ngx-translate/core";
import { ConfirmModalComponent } from "../confirm-modal/confirm-modal.component";

import { FocusTrapDirective } from "../../directives/focus-trap.directive";

/**
 * Drawer — side panel for create/edit forms. Opens from the inline-end edge
 * (right in LTR, left in RTL). Esc and backdrop click close it.
 *
 * Create the projected content only while open, so a form always starts clean:
 *   <app-drawer [open]="open()" title="…" (closed)="open.set(false)">
 *     @if (open()) { <app-my-form … /> }
 *   </app-drawer>
 */
@Component({
  selector: "app-drawer",
  standalone: true,
  imports: [FocusTrapDirective, ConfirmModalComponent, TranslatePipe],
  template: `
    @if (open()) {
      <div class="dr__backdrop" animate.leave="odl-leave-fade" (click)="requestClose()" aria-hidden="true"></div>
      <aside
        class="dr"
        animate.leave="odl-leave-slide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dr-title"
        appFocusTrap
        appFocusTrapInitial="input, select, textarea, button:not(.dr__close)"
        (appFocusTrapEscape)="requestClose()"
      >
        <header class="dr__head">
          <div class="dr__titles">
            <h2 id="dr-title" class="dr__title">{{ title() }}</h2>
            @if (subtitle()) { <p class="dr__subtitle">{{ subtitle() }}</p> }
          </div>
          <button type="button" class="dr__close" [attr.aria-label]="closeLabel()" (click)="requestClose()">
            <i class="pi pi-times" aria-hidden="true"></i>
          </button>
        </header>
        <div class="dr__body"><ng-content /></div>
      </aside>
      @if (asking()) {
        <app-confirm-modal
          [isOpen]="true"
          icon="pi pi-exclamation-triangle"
          [title]="'COMMON.DISCARD.TITLE' | translate"
          [message]="'COMMON.DISCARD.MESSAGE' | translate"
          [confirmLabel]="'COMMON.DISCARD.CONFIRM' | translate"
          [cancelLabel]="'COMMON.DISCARD.STAY' | translate"
          (confirm)="discard()"
          (cancel)="asking.set(false)"
        />
      }
    }
  `,
  styleUrl: "./drawer.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DrawerComponent {
  open = input<boolean>(false);
  title = input.required<string>();
  subtitle = input<string>("");
  closeLabel = input<string>("Close");
  closed = output<void>();
  /** Asked on ✕ / backdrop / Esc: true → confirm before the typed values are thrown away. */
  isDirty = input<() => boolean>(() => false);

  protected readonly asking = signal(false);

  protected requestClose(): void {
    if (this.isDirty()()) this.asking.set(true);
    else this.closed.emit();
  }

  protected discard(): void {
    this.asking.set(false);
    this.closed.emit();
  }
}
