"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { BookingPayload, BookingResponse, Car } from "@/app/lib/types";
import {
  CURRENCY_CODES,
  formatMoney,
  type Currency,
} from "@/app/lib/currency";
import { isValidEmail } from "@/app/lib/email";
import { useI18n } from "@/app/i18n/I18nProvider";
import type { MessageKey } from "@/app/i18n/dictionaries";
import {
  BOOKING_ERROR_CODE_KEYS,
  formatPickupTimeLabel,
  PICKUP_TIMES,
  rentalDays,
  type BookingFormViewModel,
} from "@/app/components/BookingForm/bookingForm.types";

const noopSubscribe = () => () => {};

function readPaymentParam(): "success" | "cancelled" | null {
  const value = new URLSearchParams(window.location.search).get("payment");
  return value === "success" || value === "cancelled" ? value : null;
}

export function useBookingFormController(): BookingFormViewModel {
  const { t, dateLocale, locale } = useI18n();

  const [cars, setCars] = useState<Car[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [paymentsReady, setPaymentsReady] = useState(true);

  const [currency, setCurrency] = useState<Currency>("EUR");
  const [selectedCarId, setSelectedCarId] = useState<string | null>(null);
  const [startDate, setStartDate] = useState<string | null>(null);
  const [endDate, setEndDate] = useState<string | null>(null);
  const [pickupTime, setPickupTime] = useState<string>("");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [hotel, setHotel] = useState("");
  const [additionalInfo, setAdditionalInfo] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitErrorKey, setSubmitErrorKey] = useState<MessageKey | null>(
    null
  );
  const [confirmed, setConfirmed] = useState(false);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [bookedEmail, setBookedEmail] = useState("");
  // Stripe sends the customer back with ?payment=success|cancelled.
  const paymentFromUrl = useSyncExternalStore(
    noopSubscribe,
    readPaymentParam,
    () => null
  );
  const [paymentDismissed, setPaymentDismissed] = useState(false);
  const paymentReturn = paymentDismissed ? null : paymentFromUrl;

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [res, statusRes] = await Promise.all([
          fetch("/api/cars"),
          fetch("/api/payments/status").catch(() => null),
        ]);
        if (!res.ok) throw new Error("load failed");
        const data: Car[] = await res.json();
        // Fail closed: if the status check itself fails, do not offer booking.
        const status = statusRes?.ok
          ? ((await statusRes.json()) as { ready?: boolean })
          : null;
        if (!cancelled) {
          setCars(data);
          setPaymentsReady(status?.ready === true);
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setLoadFailed(true);
          setLoading(false);
        }
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedCar = cars.find((c) => c.id === selectedCarId) ?? null;
  const showCustomerForm = Boolean(pickupTime);

  function resetCustomer() {
    setFullName("");
    setEmail("");
    setPhone("");
    setHotel("");
    setAdditionalInfo("");
    setSubmitErrorKey(null);
    setConfirmed(false);
  }

  function handleSelectCar(id: string) {
    setSelectedCarId(id);
    setStartDate(null);
    setEndDate(null);
    setPickupTime("");
    resetCustomer();
  }

  function handleDateChange(start: string | null, end: string | null) {
    setStartDate(start);
    setEndDate(end);
    setConfirmed(false);
    setSubmitErrorKey(null);
  }

  function handleCurrencyChange(next: Currency) {
    setCurrency(next);
    setConfirmed(false);
    setSubmitErrorKey(null);
  }

  function handlePickupTimeChange(time: string) {
    setPickupTime(time);
    setConfirmed(false);
    setSubmitErrorKey(null);
  }

  function handleBackHome() {
    setPaymentDismissed(true);
    setCheckoutUrl(null);
    setBookedEmail("");
    const url = new URL(window.location.href);
    url.searchParams.delete("payment");
    url.searchParams.delete("booking");
    window.history.replaceState(null, "", url);
    setSelectedCarId(null);
    setStartDate(null);
    setEndDate(null);
    setPickupTime("");
    resetCustomer();
  }

  const emailValid = isValidEmail(email.trim());
  const showEmailError = email.length > 0 && !emailValid;

  const canBook =
    Boolean(selectedCarId) &&
    Boolean(startDate) &&
    Boolean(endDate) &&
    Boolean(pickupTime) &&
    Boolean(fullName.trim()) &&
    emailValid &&
    !submitting;

  const days =
    selectedCar && startDate && endDate
      ? rentalDays(startDate, endDate)
      : null;
  const estimatedTotalEur =
    selectedCar && days !== null ? selectedCar.dailyRate * days : null;

  async function handleBook() {
    if (!canBook || !selectedCarId || !startDate || !endDate) return;

    const payload: BookingPayload = {
      locale,
      carId: selectedCarId,
      startDate,
      endDate,
      pickupTime,
      currency,
      customer: {
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        hotel: hotel.trim() || undefined,
        additionalInfo: additionalInfo.trim() || undefined,
      },
    };

    setSubmitting(true);
    setSubmitErrorKey(null);

    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          errorCode?: string;
        } | null;
        if (data?.errorCode === "PAYMENTS_UNAVAILABLE") setPaymentsReady(false);
        setSubmitErrorKey(
          (data?.errorCode && BOOKING_ERROR_CODE_KEYS[data.errorCode]) ||
            "book.errorFailed"
        );
        return;
      }
      const data = (await res.json()) as BookingResponse;
      setCheckoutUrl(data.checkoutUrl);
      setBookedEmail(payload.customer.email);
      setConfirmed(true);
    } catch {
      setSubmitErrorKey("book.errorGeneric");
    } finally {
      setSubmitting(false);
    }
  }

  const status: BookingFormViewModel["status"] = paymentReturn
    ? paymentReturn === "success"
      ? "paymentSuccess"
      : "paymentCancelled"
    : loading
    ? "loading"
    : loadFailed
      ? "error"
      : !paymentsReady
      ? "unavailable"
      : confirmed
        ? "confirmed"
        : "ready";

  const estimatedTotalLabel =
    estimatedTotalEur !== null
      ? formatMoney(estimatedTotalEur, currency, dateLocale)
      : null;

  const estimatedBreakdown =
    selectedCar && days !== null
      ? t("total.breakdown", {
          days:
            days === 1
              ? t("total.day")
              : t("total.days", { count: days }),
          rate: formatMoney(selectedCar.dailyRate, currency, dateLocale),
        })
      : null;

  return {
    status,
    currency,
    currencyOptions: CURRENCY_CODES.map((code) => ({
      code,
      label: t(`currency.${code}` as MessageKey),
    })),
    cars,
    selectedCarId,
    selectedCar,
    startDate,
    endDate,
    pickupTime,
    pickupTimeOptions: PICKUP_TIMES.map((value) => ({
      value,
      label: formatPickupTimeLabel(value, t),
    })),
    showCustomerForm,
    fullName,
    email,
    phone,
    hotel,
    additionalInfo,
    showEmailError,
    estimatedTotalLabel,
    estimatedBreakdown,
    canBook,
    submitting,
    submitError: submitErrorKey ? t(submitErrorKey) : null,
    checkoutUrl,
    bookedEmail,
    onCurrencyChange: handleCurrencyChange,
    onSelectCar: handleSelectCar,
    onDateChange: handleDateChange,
    onPickupTimeChange: handlePickupTimeChange,
    onFullNameChange: setFullName,
    onEmailChange: setEmail,
    onPhoneChange: setPhone,
    onHotelChange: setHotel,
    onAdditionalInfoChange: setAdditionalInfo,
    onBook: () => {
      void handleBook();
    },
    onBackHome: handleBackHome,
  };
}
