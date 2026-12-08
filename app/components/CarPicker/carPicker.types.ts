import type { Car } from "@/app/lib/types";
import type { Currency } from "@/app/lib/currency";

export type CarPickerItem = {
  id: string;
  name: string;
  rateLabel: string;
  selected: boolean;
};

export type CarPickerViewModel = {
  items: CarPickerItem[];
  onSelect: (id: string) => void;
};

export type CarPickerProps = {
  cars: Car[];
  selectedId: string | null;
  currency: Currency;
  onSelect: (id: string) => void;
};
