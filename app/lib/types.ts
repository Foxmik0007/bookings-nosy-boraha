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
  carId: string;
  startDate: string;
  endDate: string;
  pickupTime: string;
  currency: string;
  customer: CustomerInfo;
};
