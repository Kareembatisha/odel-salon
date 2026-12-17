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

/** What rejecting this booking will do — emitted once a reason is given. */
export interface PaymentRejectChoice {
  reason: string;
  /** true = rejected right away, same as today; false = asked for a new proof instead. */
  final: boolean;
}

/**
 * Asks for the rejection reason, then — only when there really is a choice — which outcome: a
 * lighter "ask for a new proof" (the booking moves to PaymentRejected and the slot/coupon/points
 * stay held while the customer has 15 minutes to resend) or a "reject for good" (today's
 * behavior: immediate and irreversible). When `canOfferNewProof` is false (paid with points,
 * already resubmitted twice, or the start time has passed) only the single familiar Reject button
 * shows — rejecting is always final then, so there is nothing to choose between.
 *
 *   <app-payment-reject-dialog [isOpen]="open" [canOfferNewProof]="card.canRequestNewProof" …
 *     (confirm)="onReject($event)" (cancel)="open = false" />
 *
 * Texts are already translated by the caller. The reason is trimmed; an empty one is not sent and
 * shows `requiredMessage` instead. It starts empty every time it opens.
 */
@Component({
  selector: "app-payment-reject-dialog",
  standalone: true,
  imports: [AppButtonComponent, FocusTrapDirective],
  templateUrl: "./payment-reject-dialog.component.html",
  styleUrl: "./payment-reject-dialog.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentRejectDialogComponent {
  readonly isOpen = input<boolean>(false);
  readonly title = input<string>("");
  readonly hint = input<string>("");
  readonly label = input<string>("");
  readonly placeholder = input<string>("");
  readonly requiredMessage = input<string>("");
  readonly maxLength = input<number>(500);
  readonly busy = input<boolean>(false);

  /** Whether to offer "ask for a new proof" at all — otherwise only "Reject" (always final) shows. */
  readonly canOfferNewProof = input<boolean>(false);
  readonly cancelLabel = input<string>("");
  /** Shown alone when `canOfferNewProof` is false. */
  readonly rejectLabel = input<string>("");
  /** Shown next to `rejectForGoodLabel` when `canOfferNewProof` is true. */
  readonly askNewProofLabel = input<string>("");
  readonly rejectForGoodLabel = input<string>("");

  readonly confirm = output<PaymentRejectChoice>();
  readonly cancel = output<void>();

  protected readonly reason = signal("");
  private readonly submitted = signal(false);

  protected readonly counter = computed(() => `${this.reason().length}/${this.maxLength()}`);

  protected readonly error = computed(() =>
    this.submitted() && !this.reason().trim() ? this.requiredMessage() : "",
  );

  constructor() {
    effect(() => {
      if (this.isOpen()) {
        this.reason.set("");
        this.submitted.set(false);
      }
    });
  }

  protected onInput(event: Event): void {
    this.reason.set((event.target as HTMLTextAreaElement).value);
  }

  protected submit(final: boolean): void {
    if (this.busy()) return;
    this.submitted.set(true);

    const reason = this.reason().trim();
    if (!reason) return;
    this.confirm.emit({ reason, final });
  }

  protected onBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.cancel.emit();
  }
}
