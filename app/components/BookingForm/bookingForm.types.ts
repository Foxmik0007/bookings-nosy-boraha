import type { MessageKey } from "@/app/i18n/dictionaries";
import type { Currency } from "@/app/lib/currency";
import type { Car } from "@/app/lib/types";
import { PICKUP_TIMES } from "@/app/lib/booking";

export { PICKUP_TIMES };

export const BOOKING_ERROR_CODE_KEYS: Record<string, MessageKey> = {
  MISSING_FIELDS: "book.errorMissing",
  INVALID_EMAIL: "book.errorInvalidEmail",
  INVALID_JSON: "book.errorFailed",
  INVALID_DATES: "book.errorInvalidDates",
  INVALID_PICKUP_TIME: "book.errorInvalidPickupTime",
  INVALID_CURRENCY: "book.errorInvalidCurrency",
  CAR_NOT_FOUND: "book.errorCarNotFound",
  DATE_CONFLICT: "book.errorDateConflict",
  PAYMENT_SETUP_FAILED: "book.errorPaymentSetup",
  PAYMENTS_UNAVAILABLE: "book.errorPaymentSetup",
  EMAIL_FAILED: "book.errorEmailFailed",
  RATE_LIMITED: "book.errorRateLimited",
  BOOKING_BUSY: "book.errorBusy",
  SERVER_ERROR: "book.errorGeneric",
};

// Shared with the server so the shown estimate always equals the charged amount.
export { rentalDays } from "@/app/lib/dates";

export function formatPickupTimeLabel(
  time: string,
  t: (key: MessageKey, params?: Record<string, string | number>) => string
): string {
  const hour = Number(time.split(":")[0]);
  if (hour === 12) return t("pickupTime.pm");
  return t("pickupTime.am", { hour });
}

export type BookingFormViewModel = {
  status:
    | "loading"
    | "error"
    | "confirmed"
    | "ready"
    | "unavailable"
    | "paymentSuccess"
    | "paymentCancelled";
  currency: Currency;
  currencyOptions: { code: Currency; label: string }[];
  cars: Car[];
  selectedCarId: string | null;
  selectedCar: Car | null;
  startDate: string | null;
  endDate: string | null;
  pickupTime: string;
  pickupTimeOptions: { value: string; label: string }[];
  showCustomerForm: boolean;
  fullName: string;
  email: string;
  phone: string;
  hotel: string;
  additionalInfo: string;
  showEmailError: boolean;
  estimatedTotalLabel: string | null;
  estimatedBreakdown: string | null;
  canBook: boolean;
  submitting: boolean;
  submitError: string | null;
  /** Stripe Checkout URL returned after booking. */
  checkoutUrl: string | null;
  bookedEmail: string;
  onCurrencyChange: (currency: Currency) => void;
  onSelectCar: (id: string) => void;
  onDateChange: (start: string | null, end: string | null) => void;
  onPickupTimeChange: (time: string) => void;
  onFullNameChange: (value: string) => void;
  onEmailChange: (value: string) => void;
  onPhoneChange: (value: string) => void;
  onHotelChange: (value: string) => void;
  onAdditionalInfoChange: (value: string) => void;
  onBook: () => void;
  onBackHome: () => void;
};
