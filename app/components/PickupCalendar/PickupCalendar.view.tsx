"use client";

import type { PickupCalendarViewModel } from "@/app/components/PickupCalendar/pickupCalendar.types";

type PickupCalendarViewProps = {
  model: PickupCalendarViewModel;
};

export function PickupCalendarView({ model }: PickupCalendarViewProps) {
  return (
    <div className="mx-auto w-full max-w-sm">
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          onClick={model.onPrevMonth}
          className="px-2 py-1 text-sm text-zinc-600 hover:text-zinc-900"
          aria-label={model.prevMonthLabel}
        >
          ‹
        </button>
        <span className="text-sm font-medium text-zinc-900">
          {model.monthLabel}
        </span>
        <button
          type="button"
          onClick={model.onNextMonth}
          className="px-2 py-1 text-sm text-zinc-600 hover:text-zinc-900"
          aria-label={model.nextMonthLabel}
        >
          ›
        </button>
      </div>

      <div className="grid grid-cols-7 gap-0.5 text-center text-xs text-zinc-500">
        {model.weekdayLabels.map((label) => (
          <div key={label} className="py-1 font-medium">
            {label}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-0.5 text-center">
        {model.cells.map((cell) => {
          if (!cell.iso || cell.dayNumber === null) {
            return <div key={cell.key} />;
          }

          return (
            <button
              key={cell.key}
              type="button"
              disabled={cell.disabled}
              onClick={() => model.onDayClick(cell.iso!)}
              className={`aspect-square text-sm transition-colors ${
                cell.disabled
                  ? "cursor-not-allowed text-zinc-300 line-through"
                  : cell.selected
                    ? "bg-zinc-900 text-white"
                    : "text-zinc-900 hover:bg-zinc-100"
              } ${cell.isEndpoint ? "font-semibold" : ""}`}
              title={cell.title}
            >
              {cell.dayNumber}
            </button>
          );
        })}
      </div>

      <p className="mt-3 text-center text-xs text-zinc-500">{model.rangeHint}</p>
    </div>
  );
}
