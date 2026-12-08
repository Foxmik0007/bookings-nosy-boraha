"use client";

import type { CarPickerViewModel } from "@/app/components/CarPicker/carPicker.types";

type CarPickerViewProps = {
  model: CarPickerViewModel;
};

export function CarPickerView({ model }: CarPickerViewProps) {
  return (
    <div className="flex flex-col gap-1">
      {model.items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => model.onSelect(item.id)}
          className={`flex w-full items-center justify-between px-3 py-2.5 text-left text-sm transition-colors ${
            item.selected
              ? "bg-zinc-900 text-white"
              : "bg-transparent text-zinc-900 hover:bg-zinc-100"
          }`}
        >
          <span className="font-medium">{item.name}</span>
          <span className={item.selected ? "text-zinc-300" : "text-zinc-500"}>
            {item.rateLabel}
          </span>
        </button>
      ))}
    </div>
  );
}
