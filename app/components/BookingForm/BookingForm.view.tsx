"use client";

import { useI18n } from "@/app/i18n/I18nProvider";
import { CarPicker } from "@/app/components/CarPicker";
import { PickupCalendar } from "@/app/components/PickupCalendar";
import type { BookingFormViewModel } from "@/app/components/BookingForm/bookingForm.types";

const inputClass =
  "w-full border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900";

type BookingFormViewProps = {
  model: BookingFormViewModel;
};

export function BookingFormView({ model }: BookingFormViewProps) {
  const { t } = useI18n();

  if (model.status === "loading") {
    return <p className="text-sm text-zinc-500">{t("cars.loading")}</p>;
  }

  if (model.status === "error") {
    return <p className="text-sm text-red-600">{t("cars.loadError")}</p>;
  }

  if (model.status === "unavailable") {
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center" role="alert">
        <h2 className="text-xl font-semibold text-zinc-900">
          {t("unavailable.title")}
        </h2>
        <p className="max-w-md text-sm leading-relaxed text-zinc-600">
          {t("unavailable.message")}
        </p>
      </div>
    );
  }

  if (model.status === "paymentSuccess" || model.status === "paymentCancelled") {
    const success = model.status === "paymentSuccess";
    return (
      <div className="flex flex-col items-center gap-4 py-8 text-center">
        <h2 className="text-xl font-semibold text-zinc-900">
          {t(success ? "payment.successTitle" : "payment.cancelledTitle")}
        </h2>
        <p className="max-w-md text-sm leading-relaxed text-zinc-600">
          {t(success ? "payment.successMessage" : "payment.cancelledMessage")}
        </p>
        <button
          type="button"
          onClick={model.onBackHome}
          className="mt-2 bg-zinc-900 px-6 py-2.5 text-sm font-medium text-white"
        >
          {t("confirm.backHome")}
        </button>
      </div>
    );
  }

  if (model.status === "confirmed") {
    return (
      <div className="flex flex-col items-center gap-4 py-8 text-center">
        <h2 className="text-xl font-semibold text-zinc-900">
          {t("confirm.title")}
        </h2>
        <p className="max-w-md text-sm leading-relaxed text-zinc-600">
          {t("confirm.emailSent", { email: model.bookedEmail })}
        </p>
        <p className="max-w-md text-xs text-zinc-500">{t("confirm.holdNote")}</p>
        {model.checkoutUrl && (
          <a
            href={model.checkoutUrl}
            className="mt-2 bg-zinc-900 px-6 py-2.5 text-sm font-medium text-white"
          >
            {t("confirm.payNow")}
          </a>
        )}
        <button
          type="button"
          onClick={model.onBackHome}
          className="text-sm text-zinc-600 underline underline-offset-4"
        >
          {t("confirm.backHome")}
        </button>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-8">
      <section>
        <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-zinc-500">
          {t("currency.label")}
        </h2>
        <select
          value={model.currency}
          onChange={(e) =>
            model.onCurrencyChange(
              e.target.value as BookingFormViewModel["currency"]
            )
          }
          className="w-full max-w-xs border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900"
        >
          {model.currencyOptions.map((option) => (
            <option key={option.code} value={option.code}>
              {option.label}
            </option>
          ))}
        </select>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-zinc-500">
          {t("cars.label")}
        </h2>
        <CarPicker
          cars={model.cars}
          selectedId={model.selectedCarId}
          currency={model.currency}
          onSelect={model.onSelectCar}
        />
      </section>

      {model.selectedCar && (
        <>
          <section>
            <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-zinc-500">
              {t("calendar.label")}
            </h2>
            <PickupCalendar
              unavailableDates={model.selectedCar.unavailableDates}
              startDate={model.startDate}
              endDate={model.endDate}
              onChange={model.onDateChange}
            />
          </section>

          <section>
            <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-zinc-500">
              {t("pickupTime.label")}
            </h2>
            <div
              role="listbox"
              aria-label={t("pickupTime.label")}
              className="grid grid-cols-4 gap-2"
            >
              {model.pickupTimeOptions.map((option) => {
                const selected = option.value === model.pickupTime;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => model.onPickupTimeChange(option.value)}
                    className={`px-2 py-2 text-sm transition-colors ${
                      selected
                        ? "bg-zinc-900 text-white"
                        : "border border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-100"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-xs text-zinc-500">
              {t("pickupTime.hint")}
            </p>
          </section>

          {model.showCustomerForm && (
            <section>
              <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-zinc-500">
                {t("customer.label")}
              </h2>
              <p className="mb-3 text-sm text-zinc-600">{t("customer.intro")}</p>
              <div className="flex flex-col gap-3">
                <label className="flex flex-col gap-1 text-sm">
                  <span className="text-zinc-700">
                    {t("customer.fullName")}{" "}
                    <span className="text-zinc-400">
                      {t("customer.required")}
                    </span>
                  </span>
                  <input
                    type="text"
                    value={model.fullName}
                    onChange={(e) => model.onFullNameChange(e.target.value)}
                    className={inputClass}
                    autoComplete="name"
                    required
                  />
                </label>
                <label className="flex flex-col gap-1 text-sm">
                  <span className="text-zinc-700">
                    {t("customer.email")}{" "}
                    <span className="text-zinc-400">
                      {t("customer.required")}
                    </span>
                  </span>
                  <input
                    type="email"
                    value={model.email}
                    onChange={(e) => model.onEmailChange(e.target.value)}
                    className={`${inputClass} ${
                      model.showEmailError ? "border-red-500" : ""
                    }`}
                    autoComplete="email"
                    required
                    aria-invalid={model.showEmailError}
                    aria-describedby="email-help email-error"
                  />
                  <span id="email-help" className="text-xs text-zinc-500">
                    {t("customer.emailHelp")}
                  </span>
                  {model.showEmailError && (
                    <span id="email-error" className="text-xs text-red-600">
                      {t("customer.emailInvalid")}
                    </span>
                  )}
                </label>
                <label className="flex flex-col gap-1 text-sm">
                  <span className="text-zinc-700">
                    {t("customer.phone")}{" "}
                    <span className="text-zinc-400">
                      {t("customer.optional")}
                    </span>
                  </span>
                  <input
                    type="tel"
                    value={model.phone}
                    onChange={(e) => model.onPhoneChange(e.target.value)}
                    className={inputClass}
                    autoComplete="tel"
                    aria-describedby="phone-help"
                  />
                  <span id="phone-help" className="text-xs text-zinc-500">
                    {t("customer.phoneHelp")}
                  </span>
                </label>
                <label className="flex flex-col gap-1 text-sm">
                  <span className="text-zinc-700">
                    {t("customer.hotel")}{" "}
                    <span className="text-zinc-400">
                      {t("customer.optional")}
                    </span>
                  </span>
                  <input
                    type="text"
                    value={model.hotel}
                    onChange={(e) => model.onHotelChange(e.target.value)}
                    className={inputClass}
                  />
                </label>
                <label className="flex flex-col gap-1 text-sm">
                  <span className="text-zinc-700">
                    {t("customer.additionalInfo")}{" "}
                    <span className="text-zinc-400">
                      {t("customer.optional")}
                    </span>
                  </span>
                  <textarea
                    value={model.additionalInfo}
                    onChange={(e) =>
                      model.onAdditionalInfoChange(e.target.value)
                    }
                    className={`${inputClass} min-h-20 resize-y`}
                    rows={3}
                  />
                </label>
              </div>
            </section>
          )}

          {model.estimatedTotalLabel && model.estimatedBreakdown && (
            <section>
              <h2 className="mb-1 text-sm font-medium uppercase tracking-wide text-zinc-500">
                {t("total.label")}
              </h2>
              <p className="text-lg font-semibold text-zinc-900">
                {model.estimatedTotalLabel}
              </p>
              <p className="mt-0.5 text-xs text-zinc-500">
                {model.estimatedBreakdown}
              </p>
            </section>
          )}

          {model.showCustomerForm && (
            <section>
              <button
                type="button"
                disabled={!model.canBook}
                onClick={model.onBook}
                className="bg-zinc-900 px-6 py-2.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                {model.submitting ? t("book.submitting") : t("book.label")}
              </button>
              <p className="mt-2 text-xs text-zinc-500">
                {t("book.paymentNote")}
              </p>
              {model.submitError && (
                <p className="mt-2 text-sm text-red-600">{model.submitError}</p>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
