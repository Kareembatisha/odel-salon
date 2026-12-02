import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";

import { SwitchComponent } from "@shared/components/switch/switch.component";

/**
 * One on/off setting of the Settings page: a title, a line saying what it does, and the switch.
 * Controlled — the card owns `checked` and reacts to `toggled`.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-settings-toggle",
  standalone: true,
  imports: [SwitchComponent],
  template: `
    <div class="toggle" [class.toggle--divided]="divided()">
      <div class="toggle__text">
        <p class="toggle__title">{{ title() }}</p>
        @if (hint()) {
          <p class="toggle__hint">{{ hint() }}</p>
        }
      </div>
      <app-switch [checked]="checked()" [disabled]="disabled()" [label]="title()" (toggled)="toggled.emit($event)" />
    </div>
  `,
  styleUrl: "./settings-toggle.scss",
})
export class SettingsToggleComponent {
  /** Already translated; also the switch's accessible name. */
  readonly title = input.required<string>();
  readonly hint = input<string>("");
  readonly checked = input<boolean>(false);
  readonly disabled = input<boolean>(false);
  /** A line under the row (the design separates the toggles from what follows). */
  readonly divided = input<boolean>(true);

  readonly toggled = output<boolean>();
}
