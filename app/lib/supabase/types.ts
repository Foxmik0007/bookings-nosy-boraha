export type DbCar = {
  id: string;
  name: string;
  daily_rate_eur: number | string;
  image_url: string | null;
  active: boolean;
};

export type BookingStatus = "pending" | "confirmed" | "cancelled";

export type DbBooking = {
  id: string;
  car_id: string;
  start_date: string;
  end_date: string;
  pickup_time: string;
  currency: string;
  full_name: string;
  email: string;
  phone: string | null;
  hotel: string | null;
  additional_info: string | null;
  status: BookingStatus;
  created_at: string;
  locale: string | null;
  amount_total: number | string | null;
  stripe_checkout_session_id: string | null;
  stripe_payment_intent_id: string | null;
  payment_link_sent_at: string | null;
  paid_at: string | null;
  confirmation_sent_at: string | null;
};

export const ACTIVE_BOOKING_STATUSES = ["pending", "confirmed"] as const;
