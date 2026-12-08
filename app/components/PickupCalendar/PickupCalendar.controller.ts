"use client";

import { useMemo, useState } from "react";
import { useI18n } from "@/app/i18n/I18nProvider";
import type { MessageKey } from "@/app/i18n/dictionaries";
import type {
  CalendarDayCell,
  PickupCalendarProps,
  PickupCalendarViewModel,
} from "@/app/components/PickupCalendar/pickupCalendar.types";

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function datesInRange(start: string, end: string): string[] {
  const result: string[] = [];
  const cur = parseISODate(start);
  const last = parseISODate(end);
  while (cur <= last) {
    result.push(toISODate(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return result;
}

function rangeOverlapsUnavailable(
  start: string,
  end: string,
  unavailable: Set<string>
): boolean {
  return datesInRange(start, end).some((d) => unavailable.has(d));
}

const WEEKDAY_KEYS: MessageKey[] = [
  "calendar.weekday.0",
  "calendar.weekday.1",
  "calendar.weekday.2",
  "calendar.weekday.3",
  "calendar.weekday.4",
  "calendar.weekday.5",
  "calendar.weekday.6",
];

export function usePickupCalendarController({
  unavailableDates,
  startDate,
  endDate,
  onChange,
}: PickupCalendarProps): PickupCalendarViewModel {
  const { t, dateLocale } = useI18n();
  const today = startOfDay(new Date());
  const maxDate = new Date(today);
  maxDate.setFullYear(maxDate.getFullYear() + 1);
  const maxDateIso = toISODate(maxDate);

  const [viewMonth, setViewMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  );

  const unavailable = useMemo(
    () => new Set(unavailableDates),
    [unavailableDates]
  );

  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = new Date(year, month, 1).getDay();

  const monthLabel = viewMonth.toLocaleString(dateLocale, {
    month: "long",
    year: "numeric",
  });

  function isPast(iso: string): boolean {
    return parseISODate(iso) < today;
  }

  function isBeyondMax(iso: string): boolean {
    return parseISODate(iso) > maxDate;
  }

  function isUnavailable(iso: string): boolean {
    return unavailable.has(iso);
  }

  function isDisabled(iso: string): boolean {
    return isPast(iso) || isBeyondMax(iso) || isUnavailable(iso);
  }

  function isInSelectedRange(iso: string): boolean {
    if (!startDate) return false;
    if (!endDate) return iso === startDate;
    return iso >= startDate && iso <= endDate;
  }

  function handleDayClick(iso: string) {
    if (isDisabled(iso)) return;

    if (!startDate || (startDate && endDate)) {
      onChange(iso, null);
      return;
    }

    if (iso < startDate) {
      onChange(iso, null);
      return;
    }

    if (iso > maxDateIso) {
      return;
    }

    if (rangeOverlapsUnavailable(startDate, iso, unavailable)) {
      onChange(iso, null);
      return;
    }

    onChange(startDate, iso);
  }

  const rawCells: (string | null)[] = [];
  for (let i = 0; i < firstWeekday; i++) rawCells.push(null);
  for (let day = 1; day <= daysInMonth; day++) {
    rawCells.push(toISODate(new Date(year, month, day)));
  }

  const cells: CalendarDayCell[] = rawCells.map((iso, i) => {
    if (!iso) {
      return {
        key: `empty-${i}`,
        iso: null,
        dayNumber: null,
        disabled: true,
        selected: false,
        isEndpoint: false,
      };
    }

    const disabled = isDisabled(iso);
    return {
      key: iso,
      iso,
      dayNumber: parseISODate(iso).getDate(),
      disabled,
      selected: isInSelectedRange(iso),
      isEndpoint: iso === startDate || iso === endDate,
      title: isUnavailable(iso)
        ? t("calendar.unavailable")
        : isPast(iso)
          ? t("calendar.pastDate")
          : isBeyondMax(iso)
            ? t("calendar.beyondMax")
            : undefined,
    };
  });

  const rangeHint =
    startDate && endDate
      ? t("calendar.range", { start: startDate, end: endDate })
      : startDate
        ? t("calendar.selectEnd", { start: startDate })
        : t("calendar.selectRange");

  const maxMonth = new Date(maxDate.getFullYear(), maxDate.getMonth(), 1);
  const minMonth = new Date(today.getFullYear(), today.getMonth(), 1);

  return {
    monthLabel,
    weekdayLabels: WEEKDAY_KEYS.map((key) => t(key)),
    cells,
    rangeHint,
    prevMonthLabel: t("calendar.prevMonth"),
    nextMonthLabel: t("calendar.nextMonth"),
    onPrevMonth: () => {
      const prev = new Date(year, month - 1, 1);
      if (prev < minMonth) return;
      setViewMonth(prev);
    },
    onNextMonth: () => {
      const next = new Date(year, month + 1, 1);
      if (next > maxMonth) return;
      setViewMonth(next);
    },
    onDayClick: handleDayClick,
  };
}
