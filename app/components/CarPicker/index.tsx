"use client";

import { useCarPickerController } from "@/app/components/CarPicker/CarPicker.controller";
import { CarPickerView } from "@/app/components/CarPicker/CarPicker.view";
import type { CarPickerProps } from "@/app/components/CarPicker/carPicker.types";

export function CarPicker(props: CarPickerProps) {
  const model = useCarPickerController(props);
  return <CarPickerView model={model} />;
}
