import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { TranslateModule, TranslateService } from "@ngx-translate/core";
import { of, throwError } from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

import en from "../../../../../assets/i18n/en.json";
import { NotificationService } from "@core/services/notification.service";
import { ApiResponse } from "@shared/model/api_response.model";
import { AuthService } from "../../../auth/service/auth.service";
import { SupportMessage, SupportMessageStatus } from "../../model/support.model";
import { SUPPORT_REPOSITORY } from "../../repository/support.repository";
import { SupportMessages } from "./support-messages";

const msg = (id: number, over: Partial<SupportMessage> = {}): SupportMessage => ({
  id,
  message: `Please help #${id}`,
  status: SupportMessageStatus.New,
  customerId: 100 + id,
  customerName: `Customer ${id}`,
  email: `c${id}@mail.com`,
  countryCode: "+20",
  phoneNumber: "+201001234567",
  createdAt: "2026-11-30T09:15:42Z",
  handledAt: null,
  handledByName: null,
  ...over,
});

describe("SupportMessages", () => {
  let fixture: ComponentFixture<SupportMessages>;
  let rows: SupportMessage[];
  let granted: string[];
  let getMessages: ReturnType<typeof vi.fn>;
  let markHandled: ReturnType<typeof vi.fn>;
  let deleteMessages: ReturnType<typeof vi.fn>;
  let notify: { success: ReturnType<typeof vi.fn> };

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? "";
  const cards = () => Array.from(el().querySelectorAll<HTMLElement>("li.message"));
  const button = (root: ParentNode, label: string) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>("app-button button")).find((b) =>
      (b.textContent ?? "").includes(label),
    );
  const dialogConfirm = () =>
    el().querySelector<HTMLButtonElement>(".dialog__actions app-button:last-child button");

  async function open() {
    fixture = TestBed.createComponent(SupportMessages);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  async function settle() {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    rows = [
      msg(3),
      msg(2, {
        status: SupportMessageStatus.Handled,
        handledAt: "2026-11-28T19:02:11Z",
        handledByName: "Mona Adel",
      }),
    ];
    granted = [
      "SupportMessage.View",
      "SupportMessage.Edit",
      "SupportMessage.Delete",
      "Customer.View",
    ];
    const ok = (): ApiResponse<null> => ({
      status: true,
      statusCode: 200,
      message: "ok",
      errors: null,
      meta: null,
      data: null,
    });
    getMessages = vi.fn(() =>
      of({
        status: true,
        statusCode: 200,
        message: "ok",
        errors: null,
        data: rows,
        meta: {
          currentPage: 1,
          pageSize: 10,
          totalPages: 1,
          totalCount: rows.length,
          hasPreviousPage: false,
          hasNextPage: false,
          additionalData: { newCount: 1, handledCount: 1 },
        },
      } as ApiResponse<SupportMessage[]>),
    );
    markHandled = vi.fn(() => of(ok()));
    deleteMessages = vi.fn(() => of(ok()));
    notify = { success: vi.fn() };

    TestBed.configureTestingModule({
      imports: [SupportMessages, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        { provide: SUPPORT_REPOSITORY, useValue: { getMessages, markHandled, deleteMessages } },
        { provide: NotificationService, useValue: notify },
        { provide: AuthService, useValue: { hasPermission: (p: string) => granted.includes(p) } },
      ],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation("en", en);
    translate.use("en");
  });

  it("shows the messages newest first as cards: who, when, how to answer, and the words", async () => {
    await open();

    expect(cards()).toHaveLength(2);
    const first = cards()[0];
    expect(first.textContent).toContain("Customer 3");
    expect(first.textContent).toContain("Please help #3");
    expect(first.textContent).toContain("Nov 30, 2026");
    expect(first.querySelector<HTMLAnchorElement>('a[href^="tel:"]')?.getAttribute("href")).toBe(
      "tel:+201001234567",
    );
    expect(first.querySelector<HTMLAnchorElement>('a[href^="mailto:"]')?.getAttribute("href")).toBe(
      "mailto:c3@mail.com",
    );
    expect(first.querySelector("a.who__name")?.getAttribute("href")).toBe("/main/customers/103");
  });

  it("marks New messages with an accent edge, and Handled ones say who handled them", async () => {
    await open();

    expect(cards()[0].classList).toContain("message--new");
    expect(cards()[0].textContent).toContain("New");
    expect(cards()[1].classList).not.toContain("message--new");
    expect(cards()[1].textContent).toContain("Handled by Mona Adel");
  });

  it("shows the tab counts from the response", async () => {
    await open();
    const labels = Array.from(el().querySelectorAll("app-tabs [role=tab]")).map((t) =>
      t.textContent?.replace(/\s+/g, " ").trim(),
    );

    expect(labels).toEqual(["All2", "New1", "Handled1"]);
  });

  it("filters by the clicked tab", async () => {
    await open();
    el().querySelectorAll<HTMLElement>("app-tabs [role=tab]")[1].click();
    fixture.detectChanges();

    expect(getMessages).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: SupportMessageStatus.New }),
    );
  });

  it("marks one message handled from its card", async () => {
    await open();
    button(cards()[0], "Mark as handled")!.click();
    await settle();

    expect(markHandled).toHaveBeenCalledWith({ ids: [3] });
    expect(notify.success).toHaveBeenCalledWith("SUPPORT.HANDLED");
  });

  it("offers Mark as handled only on a New message", async () => {
    await open();

    expect(button(cards()[0], "Mark as handled")).toBeDefined();
    expect(button(cards()[1], "Mark as handled")).toBeUndefined();
  });

  it("asks before deleting, then deletes", async () => {
    await open();
    button(cards()[0], "Delete")!.click();
    fixture.detectChanges();

    expect(el().querySelector("app-confirm-modal")?.textContent).toContain("Delete this message?");
    expect(deleteMessages).not.toHaveBeenCalled();

    dialogConfirm()!.click();
    await settle();

    expect(deleteMessages).toHaveBeenCalledWith({ ids: [3] });
    expect(notify.success).toHaveBeenCalledWith("SUPPORT.DELETED");
  });

  it("works on a selection: mark handled and delete together", async () => {
    await open();
    el().querySelector<HTMLInputElement>("label.bulk__all input")!.click();
    fixture.detectChanges();

    expect(el().querySelector(".bulk__actions")?.textContent).toContain("2");
    button(el().querySelector(".bulk__actions")!, "Mark as handled")!.click();
    await settle();
    expect(markHandled).toHaveBeenCalledWith({ ids: [3, 2] });
  });

  it("hides the actions the user may not use", async () => {
    granted = ["SupportMessage.View"];
    await open();

    expect(button(el(), "Mark as handled")).toBeUndefined();
    expect(button(el(), "Delete")).toBeUndefined();
    expect(el().querySelector("input.odl-check")).toBeNull();
    expect(el().querySelector("a.who__name")).toBeNull(); // no Customer.View
  });

  it("explains an empty inbox", async () => {
    rows = [];
    await open();
    expect(text()).toContain("No messages yet");
  });

  it("offers a retry when the first read fails", async () => {
    getMessages.mockReturnValue(throwError(() => new Error("500")));
    await open();

    expect(el().querySelector("app-failed-state")).not.toBeNull();
  });
});
