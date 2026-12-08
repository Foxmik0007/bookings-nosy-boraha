"use client";

import { formatMoney } from "@/app/lib/currency";
import { useI18n } from "@/app/i18n/I18nProvider";
import type { MessageKey } from "@/app/i18n/dictionaries";
import type {
  CarPickerProps,
  CarPickerViewModel,
} from "@/app/components/CarPicker/carPicker.types";

const CAR_NAME_KEYS: Record<string, MessageKey> = {
  civic: "cars.name.civic",
  rav4: "cars.name.rav4",
  model3: "cars.name.model3",
  f150: "cars.name.f150",
};

export function useCarPickerController({
  cars,
  selectedId,
  currency,
  onSelect,
}: CarPickerProps): CarPickerViewModel {
  const { t, dateLocale } = useI18n();

  return {
    items: cars.map((car) => {
      const nameKey = CAR_NAME_KEYS[car.id];
      return {
        id: car.id,
        name: nameKey ? t(nameKey) : car.name,
        rateLabel: `${formatMoney(car.dailyRate, currency, dateLocale)}${t("cars.perDay")}`,
        selected: car.id === selectedId,
      };
    }),
    onSelect,
  };
}
