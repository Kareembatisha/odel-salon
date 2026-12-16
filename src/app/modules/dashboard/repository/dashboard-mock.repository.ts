import { Injectable, inject } from "@angular/core";
import { Observable, of } from "rxjs";

import { MockDb } from "@core/mock/mock-db";
import { mockReply } from "@core/mock/mock-responses";
import { ApiResponse } from "@shared/model/api_response.model";
import { cairoToday } from "@shared/utils/salon-date.util";
import { CardPaymentStatus } from "../../bookings/model/booking.model";
import {
  OverviewBarberStatus,
  OverviewBookingStatus,
  OverviewBookingType,
  OverviewChairType,
  OverviewCounters,
  OverviewData,
  OverviewHourState,
} from "../model/overview.model";
import { IDashboardRepository } from "./dashboard.repository";

/** A fixed, believable day for development: the numbers of the API contract's sample response. */
@Injectable({ providedIn: "root" })
export class DashboardMockRepository implements IDashboardRepository {
  private readonly db = inject(MockDb);

  getOverview(branchId: number): Observable<ApiResponse<OverviewData>> {
    const branch = this.db.branches.find((b) => b.id === branchId);
    if (!branch) {
      return of({
        status: false,
        statusCode: 404,
        message: "Branch not found",
        errors: null,
        meta: null,
        data: null as unknown as OverviewData,
      });
    }

    const date = cairoToday();
    const at = (time: string): string => `${date}T${time}:00`;
    const name = (nameEn: string, nameAr: string) => ({ nameAr, nameEn });
    const cardRefundIssues = this.cardRefundIssues(branchId);

    return mockReply<OverviewData>({
      branch: { id: branch.id, nameAr: branch.nameAr, nameEn: branch.nameEn },
      date,
      generatedAt: at("19:20"),
      summary: {
        revenue: 9840,
        revenueLastWeek: 8785,
        lastWeekDate: date,
        revenueChangePercent: 12,
        sessionsCount: 42,
        doneCount: 18,
        inSessionCount: 3,
        leftCount: 19,
        missedCount: 2,
        weekMissedRate: 4.8,
        weekMissedRateChange: 1.1,
        averageRating: 4.8,
        reviewsCount: 312,
      },
      inSession: [
        {
          bookingId: 1301,
          bookingNumber: "OD-001301",
          type: OverviewBookingType.Vip,
          customerName: "Ahmed Hassan",
          barberId: 4,
          barberName: "Karim",
          items: [name("Haircut + Beard trim", "قصّة شعر + تهذيب اللحية")],
          startAt: at("19:00"),
          startedAt: at("19:02"),
          expectedEndAt: at("20:05"),
          homeAddress: null,
        },
        {
          bookingId: 1305,
          bookingNumber: "OD-001305",
          type: OverviewBookingType.Home,
          customerName: "Khaled Tarek",
          barberId: 9,
          barberName: "Youssef",
          items: [name("Haircut + Shave", "قصّة شعر + حلاقة")],
          startAt: at("19:15"),
          startedAt: at("19:15"),
          expectedEndAt: at("20:15"),
          homeAddress: "Nasr City, 7th District, Building 12, Floor 3",
        },
      ],
      next: [
        {
          bookingId: 1310,
          bookingNumber: "OD-001310",
          status: OverviewBookingStatus.Confirmed,
          type: OverviewBookingType.Regular,
          customerName: "Mahmoud Ali",
          barberId: 11,
          barberName: "Mostafa",
          items: [name("Haircut", "قصّة شعر")],
          startAt: at("19:30"),
          totalPrice: 120,
          pointsUsed: 0,
          isLate: false,
          canStart: true,
          homeAddress: null,
        },
        {
          bookingId: 1314,
          bookingNumber: "OD-001314",
          status: OverviewBookingStatus.PendingReview,
          type: OverviewBookingType.Vip,
          customerName: "Sherif Nabil",
          barberId: 4,
          barberName: "Karim",
          items: [name("Full Care package", "باقة العناية الكاملة")],
          startAt: at("20:20"),
          totalPrice: 480,
          pointsUsed: 400,
          isLate: false,
          canStart: false,
          homeAddress: null,
        },
      ],
      needsAction: {
        paymentReviews: { count: 5, lateCount: 2, oldestWaitingMinutes: 39, targetMinutes: 30 },
        refunds: { count: 3, amount: 376 },
        cardRefundIssues,
        lowRatings: { count: 2, days: 7 },
        homeVisits: {
          count: 2,
          next: {
            bookingId: 1320,
            startAt: at("21:00"),
            barberName: "Youssef",
            address: "Hotel in New Cairo, room 512",
          },
        },
      },
      chairs: [
        { type: OverviewChairType.Regular, total: 4, busy: 1 },
        { type: OverviewChairType.Vip, total: 2, busy: 1 },
      ],
      barbers: {
        presentCount: 4,
        totalCount: 6,
        items: [
          { barberId: 4, fullName: "Karim", status: OverviewBarberStatus.InSession },
          { barberId: 7, fullName: "Omar", status: OverviewBarberStatus.InSession },
          { barberId: 9, fullName: "Youssef", status: OverviewBarberStatus.HomeVisit },
          { barberId: 11, fullName: "Mostafa", status: OverviewBarberStatus.Available },
          { barberId: 12, fullName: "Ali", status: OverviewBarberStatus.Off },
          { barberId: 14, fullName: "Hassan", status: OverviewBarberStatus.Off },
        ],
      },
      hours: {
        openTime: "10:00:00",
        closeTime: "00:00:00",
        items: [
          { hour: 10, count: 1, state: OverviewHourState.Past },
          { hour: 11, count: 1, state: OverviewHourState.Past },
          { hour: 18, count: 5, state: OverviewHourState.Past },
          { hour: 19, count: 6, state: OverviewHourState.Current },
          { hour: 20, count: 5, state: OverviewHourState.Upcoming },
          { hour: 23, count: 1, state: OverviewHourState.Upcoming },
        ],
        peakHour: 19,
        peakCount: 6,
      },
    });
  }

  getCounters(): Observable<ApiResponse<OverviewCounters>> {
    return mockReply<OverviewCounters>({
      todayBookingsCount: 42,
      paymentReviewsCount: 5,
      cardRefundIssuesCount: this.cardRefundIssues().count,
      lowRatingsCount: 2,
    });
  }

  /** Counts/sums `db.bookings` whose card refund failed, across every branch or just one. */
  private cardRefundIssues(branchId?: number): { count: number; amount: number } {
    const failed = this.db.bookings.filter(
      (b) =>
        b.cardPayment?.status === CardPaymentStatus.RefundFailed &&
        (branchId === undefined || b.branchId === branchId),
    );
    return {
      count: failed.length,
      amount: failed.reduce((sum, b) => sum + (b.cardPayment?.refundAmount ?? 0), 0),
    };
  }
}
