import { TestBed } from "@angular/core/testing";
import { Subject, of, throwError } from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NotificationService } from "@core/services/notification.service";
import { ApiResponse } from "@shared/model/api_response.model";
import { TABLE_PAGE_SIZE } from "@shared/model/pagination.constants";
import { SupportMessage, SupportMessageStatus } from "../model/support.model";
import { SUPPORT_REPOSITORY } from "../repository/support.repository";
import { SupportMessagesService } from "./support-messages.service";

const message = (id: number): SupportMessage => ({
  id,
  message: `Message ${id}`,
  status: SupportMessageStatus.New,
  customerId: 1,
  customerName: "Ahmed",
  email: "a@b.co",
  countryCode: "+20",
  phoneNumber: "+201001234567",
  createdAt: "2026-11-30T09:15:42Z",
  handledAt: null,
  handledByName: null,
});

function page(data: SupportMessage[], currentPage = 1, extra = {}): ApiResponse<SupportMessage[]> {
  return {
    status: true,
    statusCode: 200,
    message: "ok",
    errors: null,
    data,
    meta: {
      currentPage,
      pageSize: TABLE_PAGE_SIZE,
      totalPages: 3,
      totalCount: 25,
      hasPreviousPage: currentPage > 1,
      hasNextPage: true,
      additionalData: { newCount: 6, handledCount: 19 },
      ...extra,
    },
  };
}
const done = (): ApiResponse<null> => ({
  status: true,
  statusCode: 200,
  message: "ok",
  errors: null,
  meta: null,
  data: null,
});

describe("SupportMessagesService", () => {
  let service: SupportMessagesService;
  let getMessages: ReturnType<typeof vi.fn>;
  let markHandled: ReturnType<typeof vi.fn>;
  let deleteMessages: ReturnType<typeof vi.fn>;
  let notify: { success: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    getMessages = vi.fn(() => of(page([message(1), message(2)])));
    markHandled = vi.fn(() => of(done()));
    deleteMessages = vi.fn(() => of(done()));
    notify = { success: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: SUPPORT_REPOSITORY, useValue: { getMessages, markHandled, deleteMessages } },
        { provide: NotificationService, useValue: notify },
      ],
    });
    service = TestBed.inject(SupportMessagesService);
  });

  it("opens on All, page 1, and reads the tab counts from the response", () => {
    service.initialize();

    expect(getMessages).toHaveBeenCalledWith({
      status: undefined,
      search: undefined,
      pageNumber: 1,
      pageSize: TABLE_PAGE_SIZE,
    });
    expect(service.messages()).toHaveLength(2);
    expect(service.summary()).toEqual({ newCount: 6, handledCount: 19 });
  });

  it("asks for the status of the tab, from page 1", () => {
    service.initialize();
    service.setPage(3);
    service.setTab("new");

    expect(getMessages).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: SupportMessageStatus.New, pageNumber: 1 }),
    );
    service.setTab("handled");
    expect(getMessages).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: SupportMessageStatus.Handled }),
    );
  });

  it("does nothing when the open tab is clicked again", () => {
    service.initialize();
    getMessages.mockClear();
    service.setTab("all");

    expect(getMessages).not.toHaveBeenCalled();
  });

  it("searches (trimmed, from page 1) and clears the search", () => {
    service.initialize();
    service.setPage(2);
    service.setSearch("  Ahmed ");
    expect(getMessages).toHaveBeenLastCalledWith(
      expect.objectContaining({ search: "Ahmed", pageNumber: 1 }),
    );

    service.setSearch("   ");
    expect(getMessages).toHaveBeenLastCalledWith(expect.objectContaining({ search: undefined }));
  });

  it("keeps the previous messages and flags an error when a read fails", () => {
    service.initialize();
    getMessages.mockReturnValueOnce(throwError(() => new Error("500")));
    service.load();

    expect(service.hasError()).toBe(true);
    expect(service.messages()).toHaveLength(2);
    expect(service.loading()).toBe(false);
  });

  it("only the newest request writes the list", () => {
    const slow = new Subject<ApiResponse<SupportMessage[]>>();
    getMessages.mockReturnValueOnce(slow);
    service.initialize(); // slow, never answered in time
    getMessages.mockReturnValueOnce(of(page([message(9)])));
    service.load();

    slow.next(page([message(1), message(2)]));
    expect(service.messages().map((m) => m.id)).toEqual([9]);
  });

  it("marks handled: toasts, reloads, and says so", () => {
    service.initialize();
    getMessages.mockClear();
    let ok: boolean | undefined;
    service.markHandled([1, 2]).subscribe((v) => (ok = v));

    expect(markHandled).toHaveBeenCalledWith({ ids: [1, 2] });
    expect(ok).toBe(true);
    expect(notify.success).toHaveBeenCalledWith("SUPPORT.HANDLED");
    expect(getMessages).toHaveBeenCalledTimes(1);
    expect(service.saving()).toBe(false);
  });

  it("answers false, without a toast or a reload, when the server refuses", () => {
    service.initialize();
    getMessages.mockClear();
    markHandled.mockReturnValueOnce(throwError(() => ({ status: 404 })));
    let ok: boolean | undefined;
    service.markHandled([1]).subscribe((v) => (ok = v));

    expect(ok).toBe(false);
    expect(notify.success).not.toHaveBeenCalled();
    expect(getMessages).not.toHaveBeenCalled();
  });

  it("deletes, and steps back a page when the deleted messages were all that page held", () => {
    service.initialize();
    getMessages.mockReturnValue(of(page([message(21), message(22)], 3)));
    service.setPage(3);
    getMessages.mockClear();

    service.delete([21, 22]).subscribe();

    expect(deleteMessages).toHaveBeenCalledWith({ ids: [21, 22] });
    expect(notify.success).toHaveBeenCalledWith("SUPPORT.DELETED");
    expect(getMessages).toHaveBeenLastCalledWith(expect.objectContaining({ pageNumber: 2 }));
  });

  it("stays on the page when only some of its messages were deleted", () => {
    service.initialize();
    getMessages.mockReturnValue(of(page([message(21), message(22)], 3)));
    service.setPage(3);

    service.delete([21]).subscribe();

    expect(getMessages).toHaveBeenLastCalledWith(expect.objectContaining({ pageNumber: 3 }));
  });
});
