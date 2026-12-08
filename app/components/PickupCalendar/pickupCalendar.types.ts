export type CalendarDayCell = {
  key: string;
  iso: string | null;
  dayNumber: number | null;
  disabled: boolean;
  selected: boolean;
  isEndpoint: boolean;
  title?: string;
};

export type PickupCalendarViewModel = {
  monthLabel: string;
  weekdayLabels: string[];
  cells: CalendarDayCell[];
  rangeHint: string;
  prevMonthLabel: string;
  nextMonthLabel: string;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onDayClick: (iso: string) => void;
};

export type PickupCalendarProps = {
  unavailableDates: string[];
  startDate: string | null;
  endDate: string | null;
  onChange: (start: string | null, end: string | null) => void;
};
