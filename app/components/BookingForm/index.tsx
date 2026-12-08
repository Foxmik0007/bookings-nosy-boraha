"use client";

import { useBookingFormController } from "@/app/components/BookingForm/BookingForm.controller";
import { BookingFormView } from "@/app/components/BookingForm/BookingForm.view";

export function BookingForm() {
  const model = useBookingFormController();
  return <BookingFormView model={model} />;
}
