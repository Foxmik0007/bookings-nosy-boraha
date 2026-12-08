export type DbCar = {
  id: string;
  name: string;
  daily_rate_eur: number | string;
  image_url: string | null;
  active: boolean;
};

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
  status: "pending" | "confirmed" | "cancelled";
  created_at: string;
};

export const ACTIVE_BOOKING_STATUSES = ["pending", "confirmed"] as const;
