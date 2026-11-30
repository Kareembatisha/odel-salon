import { ChangeDetectionStrategy, Component, input } from "@angular/core";

/** A caption over a run of steps ("Payment" over the first one, "Appointment" over the rest). */
export interface StepGroup {
  label: string;
  /** How many steps it covers. */
  span: number;
}

/**
 * StatusStepper — where a record is in its life: a row of steps, the finished ones ticked, the
 * current one highlighted, the rest muted.
 *
 *   <app-status-stepper label="Booking progress" [steps]="['Waiting', 'Confirmed', 'Started', 'Completed']" [current]="2" />
 *
 * `current` is the index of the step the record is at; with `complete` that last step is finished
 * too (a Completed booking). An ordered list, the current step has `aria-current="step"`.
 * It has no dates: it only shows the stage.
 */
@Component({
  selector: "app-status-stepper",
  standalone: true,
  template: `
    @if (groups().length) {
      <div class="stepper__groups" aria-hidden="true" [style.grid-template-columns]="'repeat(' + steps().length + ', minmax(0, 1fr))'">
        @for (group of groups(); track group.label) {
          <span class="stepper__group" [style.grid-column]="'span ' + group.span">{{ group.label }}</span>
        }
      </div>
    }
    <ol class="stepper" [attr.aria-label]="label() || null">
      @for (step of steps(); track $index; let i = $index) {
        <li
          class="stepper__step"
          [class.stepper__step--done]="i < current() || (complete() && i === current())"
          [class.stepper__step--current]="i === current() && !complete()"
          [attr.aria-current]="i === current() && !complete() ? 'step' : null"
        >
          <span class="stepper__dot" aria-hidden="true">
            @if (i < current() || (complete() && i === current())) {
              <i class="pi pi-check"></i>
            }
          </span>
          <span class="stepper__label">{{ step }}</span>
        </li>
      }
    </ol>
  `,
  styleUrl: "./status-stepper.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusStepperComponent {
  readonly steps = input<string[]>([]);
  readonly current = input<number>(0);
  /** The current step is finished as well. */
  readonly complete = input<boolean>(false);
  readonly label = input<string>("");
  /** Optional captions over runs of steps — to tell two phases apart. */
  readonly groups = input<StepGroup[]>([]);
}
