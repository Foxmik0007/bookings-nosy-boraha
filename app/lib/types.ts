export type Car = {
  id: string;
  name: string;
  image?: string;
  dailyRate: number;
  unavailableDates: string[]; // "YYYY-MM-DD"
};

export type CustomerInfo = {
  fullName: string;
  email: string;
  phone?: string;
  hotel?: string;
  additionalInfo?: string;
};

export type BookingPayload = {
  /** UI language, used for the Stripe page and emails. */
  locale?: "en" | "fr";
  carId: string;
  startDate: string;
  endDate: string;
  pickupTime: string;
  currency: string;
  customer: CustomerInfo;
};

export type BookingResponse = {
  ok: true;
  bookingId: string;
  /** Stripe Checkout URL (also emailed to the customer). */
  checkoutUrl: string;
  /** Always true: the link is only returned once it has been emailed. */
  emailSent: true;
};
