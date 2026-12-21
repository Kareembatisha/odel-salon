import { InjectionToken } from "@angular/core";
import { Observable } from "rxjs";

import type { NotificationCreatedEvent } from "../model/notification.model";

export const NOTIFICATION_HUB = new InjectionToken<INotificationHub>("NOTIFICATION_HUB");

/**
 * The live push channel behind the bell (`/hubs/notifications`: connect → `SelectBranch` → listen
 * for `NotificationCreated`). Not a REST repository — it's a push channel — but it is still split
 * into a real (`NotificationHubApiService`) and mock (`NotificationHubMockService`) implementation
 * behind this token, exactly like every other module's repository, so that `app.providers.prod.ts`
 * never references the mock implementation and `check:prod-bundle` stays clean.
 */
export interface INotificationHub {
  readonly notificationCreated$: Observable<NotificationCreatedEvent>;
  /** The feed is back after being down — whatever was sent meanwhile has to be fetched. */
  readonly reconnected$: Observable<void>;
  /** Connects and selects `branchId` (null = every branch). Safe to call again to reconnect. */
  connect(branchId: number | null): void;
  /** Re-selects the branch — call again whenever the selected branch changes. */
  selectBranch(branchId: number | null): void;
  disconnect(): void;
}
