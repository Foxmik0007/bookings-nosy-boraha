"use client";

import { usePickupCalendarController } from "@/app/components/PickupCalendar/PickupCalendar.controller";
import { PickupCalendarView } from "@/app/components/PickupCalendar/PickupCalendar.view";
import type { PickupCalendarProps } from "@/app/components/PickupCalendar/pickupCalendar.types";

export function PickupCalendar(props: PickupCalendarProps) {
  const model = usePickupCalendarController(props);
  return <PickupCalendarView model={model} />;
}
