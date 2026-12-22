import {
  SupportInfo,
  SupportMessage,
  SupportMessageStatus,
} from "../../modules/support/model/support.model";
import type { MockCustomer } from "./mock-db";

/** What the customer app shows under Help & support. */
export function buildSupportInfoSeed(): SupportInfo {
  return {
    phone: "19999",
    whatsapp: "+201001234567",
    email: "support@odelsalon.com",
    addressAr: "١٢ شارع التسعين، التجمع الخامس، القاهرة",
    addressEn: "12 90th Street, Fifth Settlement, Cairo",
    mapUrl: "https://maps.google.com/?q=30.0283,31.4700",
    social: {
      facebook: "https://facebook.com/odelsalon",
      instagram: "https://instagram.com/odelsalon",
      tiktok: "https://tiktok.com/@odelsalon",
      x: null,
      youtube: null,
      snapchat: null,
    },
  };
}

const MESSAGES: Array<{ text: string; hoursAgo: number; handledHoursAfter: number | null }> = [
  {
    text: "I was charged twice for booking #1052, please check.",
    hoursAgo: 3,
    handledHoursAfter: null,
  },
  { text: "Do you offer home visits in Sheikh Zayed?", hoursAgo: 20, handledHoursAfter: 2 },
  {
    text: "هل يمكن تغيير موعد الحجز إلى يوم الخميس؟ لم أجد الخيار في التطبيق.",
    hoursAgo: 26,
    handledHoursAfter: null,
  },
  {
    text: "The barber was 25 minutes late and nobody told me. I would like an explanation.",
    hoursAgo: 49,
    handledHoursAfter: null,
  },
  {
    text: "How do I use my points? I have 400 points but the app doesn't let me apply them.",
    hoursAgo: 73,
    handledHoursAfter: 5,
  },
  { text: "أريد حذف حسابي ونقل بياناتي، أرجو المساعدة.", hoursAgo: 100, handledHoursAfter: 1 },
  {
    text: "Can I book the VIP chair for a group of three on Friday evening?",
    hoursAgo: 130,
    handledHoursAfter: 20,
  },
  {
    text: "My refund for the cancelled booking hasn't arrived yet. It has been a week.",
    hoursAgo: 170,
    handledHoursAfter: null,
  },
  {
    text: "Great service! Is there a loyalty card for regular customers?",
    hoursAgo: 240,
    handledHoursAfter: 3,
  },
  {
    text: "The app crashes when I try to pay with my wallet on my phone.",
    hoursAgo: 310,
    handledHoursAfter: 8,
  },
];

/** Messages from the seeded customers, newest first in time: some New, some Handled; dates relative to now. */
export function buildSupportMessageSeed(customers: MockCustomer[], now: Date): SupportMessage[] {
  const HOUR = 3_600_000;
  return MESSAGES.map((m, i) => {
    const customer = customers[i % Math.max(customers.length, 1)];
    const created = new Date(now.getTime() - m.hoursAgo * HOUR);
    const handled =
      m.handledHoursAfter === null
        ? null
        : new Date(created.getTime() + m.handledHoursAfter * HOUR);
    return {
      id: MESSAGES.length - i + 10,
      message: m.text,
      status: handled ? SupportMessageStatus.Handled : SupportMessageStatus.New,
      customerId: customer?.id ?? 0,
      customerName: customer?.fullName ?? "Customer",
      email: customer?.email ?? "",
      countryCode: "+20",
      phoneNumber: customer?.phoneNumber ?? "",
      createdAt: created.toISOString(),
      handledAt: handled ? handled.toISOString() : null,
      handledByName: handled ? "Mona Adel" : null,
    };
  });
}
