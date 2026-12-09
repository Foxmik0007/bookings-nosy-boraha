export type Locale = "en" | "fr";

export const LOCALES: { code: Locale; labelKey: "locale.en" | "locale.fr" }[] =
  [
    { code: "en", labelKey: "locale.en" },
    { code: "fr", labelKey: "locale.fr" },
  ];

export const dictionaries = {
  en: {
    "locale.en": "English",
    "locale.fr": "Français",
    "locale.short.en": "EN",
    "locale.short.fr": "FR",
    "meta.title": "Car rental booking",
    "meta.description": "Book a rental car — pick dates and pickup time",
    "home.title": "Drive Nosy Boraha",
    "home.subtitle":
      "Welcome to Sainte Marie Island. Thank you for choosing Drive Nosy Boraha. Choose a car, pick your dates and pickup time, then book.",
    "language.label": "Language",
    "currency.label": "Currency",
    "currency.EUR": "Euro (€)",
    "currency.CAD": "CAD ($)",
    "currency.USD": "USD ($)",
    "currency.GBP": "£",
    "cars.label": "Select a car",
    "cars.loading": "Loading cars…",
    "cars.loadError": "Could not load cars. Try refreshing.",
    "cars.perDay": "/day",
    "cars.name.civic": "Honda Civic",
    "cars.name.rav4": "Toyota RAV4",
    "cars.name.model3": "Tesla Model 3",
    "cars.name.f150": "Ford F-150",
    "calendar.label": "Pickup calendar",
    "calendar.prevMonth": "Previous month",
    "calendar.nextMonth": "Next month",
    "calendar.unavailable": "Unavailable",
    "calendar.pastDate": "Past date",
    "calendar.beyondMax": "More than one year from today",
    "calendar.selectRange": "Select start date, then end date",
    "calendar.selectEnd": "Start: {start} — select end date",
    "calendar.range": "{start} → {end}",
    "calendar.weekday.0": "Su",
    "calendar.weekday.1": "Mo",
    "calendar.weekday.2": "Tu",
    "calendar.weekday.3": "We",
    "calendar.weekday.4": "Th",
    "calendar.weekday.5": "Fr",
    "calendar.weekday.6": "Sa",
    "pickupTime.label": "Pickup time",
    "pickupTime.placeholder": "Choose a time",
    "pickupTime.hint": "Available 6:00 AM – 12:00 PM",
    "pickupTime.am": "{hour}:00 AM",
    "pickupTime.pm": "12:00 PM",
    "customer.label": "Your details",
    "customer.intro":
      "We will contact you by email, or by WhatsApp if you share a number below.",
    "customer.fullName": "Full name",
    "customer.email": "Email",
    "customer.phone": "Cell / WhatsApp",
    "customer.hotel": "Hotel",
    "customer.additionalInfo": "Additional info",
    "customer.required": "(required)",
    "customer.optional": "(optional)",
    "customer.emailHelp":
      "We use this email to get in touch about your booking.",
    "customer.emailInvalid":
      "Please enter a valid email address (e.g. name@example.com).",
    "customer.phoneHelp":
      "Optional — if provided, we may contact you on WhatsApp.",
    "total.label": "Estimated total",
    "total.breakdown": "{days} × {rate}/day",
    "total.day": "1 day",
    "total.days": "{count} days",
    "book.label": "Book",
    "book.submitting": "Booking…",
    "book.errorGeneric": "Could not submit booking",
    "book.errorFailed": "Booking failed",
    "book.errorMissing": "Missing required booking fields",
    "book.errorInvalidEmail": "Please enter a valid email address",
    "book.errorInvalidDates":
      "Please choose valid dates within the next year.",
    "book.errorInvalidPickupTime": "Please choose a valid pickup time.",
    "book.errorInvalidCurrency": "Please choose a valid currency.",
    "book.errorCarNotFound": "That car is no longer available.",
    "book.errorDateConflict":
      "Those dates are no longer available for this car.",
    "book.errorPaymentSetup":
      "Online payment is temporarily unavailable, so nothing was booked or charged. Please try again later, or contact us on WhatsApp or by email.",
    "book.paymentNote":
      "After booking, you will receive a secure Stripe payment link by email. Your booking is confirmed as soon as the payment is received.",
    "confirm.title": "Your car is reserved — one last step",
    "confirm.emailSent":
      "We have sent a secure payment link to {email}. Pay now below or from the email to confirm your booking.",
    "book.errorRateLimited":
      "Too many booking attempts. Please wait a minute and try again.",
    "book.errorBusy":
      "Many people are booking this car right now, so nothing was booked or charged. Please try again in a moment.",
    "book.errorEmailFailed":
      "We could not send your payment link by email, so nothing was booked or charged. Please check your email address and try again, or contact us on WhatsApp or by email.",
    "unavailable.title": "Online booking is temporarily unavailable",
    "unavailable.message":
      "Nothing has been charged. Please contact us on WhatsApp (+261 38 55 991 17) or at drive.nosy.boraha@gmail.com and we will book your car for you.",
    "confirm.holdNote":
      "We hold your dates for 24 hours. Unpaid bookings are released automatically.",
    "confirm.payNow": "Pay now",
    "confirm.backHome": "Back to home",
    "payment.successTitle": "Payment received — thank you!",
    "payment.successMessage":
      "Your booking is confirmed. A confirmation email with all the details is on its way.",
    "payment.cancelledTitle": "Payment not completed",
    "payment.cancelledMessage":
      "Your booking is not confirmed yet. You can still pay with the link we emailed you, within 24 hours of booking.",
  },
  fr: {
    "locale.en": "English",
    "locale.fr": "Français",
    "locale.short.en": "EN",
    "locale.short.fr": "FR",
    "meta.title": "Réservation de voiture",
    "meta.description":
      "Réservez une voiture — choisissez les dates et l’heure de prise en charge",
    "home.title": "Drive Nosy Boraha",
    "home.subtitle":
      "Bienvenue à l'ïle Sainte-Marie. Merci de choisir Drive Nosy Boraha. Choisissez une voiture, vos dates et l’heure de prise en charge, puis réservez.",
    "language.label": "Langue",
    "currency.label": "Devise",
    "currency.EUR": "Euro (€)",
    "currency.CAD": "CAD ($)",
    "currency.USD": "USD ($)",
    "currency.GBP": "£",
    "cars.label": "Choisir une voiture",
    "cars.loading": "Chargement des voitures…",
    "cars.loadError":
      "Impossible de charger les voitures. Actualisez la page.",
    "cars.perDay": "/jour",
    "cars.name.civic": "Honda Civic",
    "cars.name.rav4": "Toyota RAV4",
    "cars.name.model3": "Tesla Model 3",
    "cars.name.f150": "Ford F-150",
    "calendar.label": "Calendrier de prise en charge",
    "calendar.prevMonth": "Mois précédent",
    "calendar.nextMonth": "Mois suivant",
    "calendar.unavailable": "Indisponible",
    "calendar.pastDate": "Date passée",
    "calendar.beyondMax": "Plus d’un an à partir d’aujourd’hui",
    "calendar.selectRange": "Sélectionnez la date de début, puis la date de fin",
    "calendar.selectEnd": "Début : {start} — sélectionnez la date de fin",
    "calendar.range": "{start} → {end}",
    "calendar.weekday.0": "Di",
    "calendar.weekday.1": "Lu",
    "calendar.weekday.2": "Ma",
    "calendar.weekday.3": "Me",
    "calendar.weekday.4": "Je",
    "calendar.weekday.5": "Ve",
    "calendar.weekday.6": "Sa",
    "pickupTime.label": "Heure de prise en charge",
    "pickupTime.placeholder": "Choisir une heure",
    "pickupTime.hint": "Disponible de 6 h à 12 h",
    "pickupTime.am": "{hour} h",
    "pickupTime.pm": "12 h",
    "customer.label": "Vos informations",
    "customer.intro":
      "Nous vous contacterons par e-mail, ou par WhatsApp si vous indiquez un numéro ci-dessous.",
    "customer.fullName": "Nom complet",
    "customer.email": "E-mail",
    "customer.phone": "Mobile / WhatsApp",
    "customer.hotel": "Hôtel",
    "customer.additionalInfo": "Informations supplémentaires",
    "customer.required": "(obligatoire)",
    "customer.optional": "(facultatif)",
    "customer.emailHelp":
      "Nous utilisons cet e-mail pour vous contacter au sujet de votre réservation.",
    "customer.emailInvalid":
      "Veuillez entrer une adresse e-mail valide (ex. nom@exemple.com).",
    "customer.phoneHelp":
      "Facultatif — si renseigné, nous pourrons vous contacter sur WhatsApp.",
    "total.label": "Total estimé",
    "total.breakdown": "{days} × {rate}/jour",
    "total.day": "1 jour",
    "total.days": "{count} jours",
    "book.label": "Réserver",
    "book.submitting": "Réservation…",
    "book.errorGeneric": "Impossible d’envoyer la réservation",
    "book.errorFailed": "Échec de la réservation",
    "book.errorMissing": "Champs de réservation obligatoires manquants",
    "book.errorInvalidEmail": "Veuillez entrer une adresse e-mail valide",
    "book.errorInvalidDates":
      "Veuillez choisir des dates valides dans l’année à venir.",
    "book.errorInvalidPickupTime":
      "Veuillez choisir une heure de prise en charge valide.",
    "book.errorInvalidCurrency": "Veuillez choisir une devise valide.",
    "book.errorCarNotFound": "Cette voiture n’est plus disponible.",
    "book.errorDateConflict":
      "Ces dates ne sont plus disponibles pour cette voiture.",
    "book.errorPaymentSetup":
      "Le paiement en ligne est momentanément indisponible : rien n’a été réservé ni débité. Réessayez plus tard, ou contactez-nous sur WhatsApp ou par e-mail.",
    "book.paymentNote":
      "Après la réservation, vous recevrez par e-mail un lien de paiement sécurisé Stripe. La réservation est confirmée dès réception du paiement.",
    "confirm.title": "Votre voiture est réservée — dernière étape",
    "confirm.emailSent":
      "Nous avons envoyé un lien de paiement sécurisé à {email}. Payez ci-dessous ou depuis l’e-mail pour confirmer votre réservation.",
    "book.errorRateLimited":
      "Trop de tentatives de réservation. Merci de patienter une minute avant de réessayer.",
    "book.errorBusy":
      "Beaucoup de personnes réservent cette voiture en ce moment : rien n’a été réservé ni débité. Merci de réessayer dans un instant.",
    "book.errorEmailFailed":
      "Nous n’avons pas pu envoyer votre lien de paiement par e-mail : rien n’a été réservé ni débité. Vérifiez votre adresse e-mail et réessayez, ou contactez-nous sur WhatsApp ou par e-mail.",
    "unavailable.title": "La réservation en ligne est momentanément indisponible",
    "unavailable.message":
      "Aucun montant n’a été débité. Contactez-nous sur WhatsApp (+261 38 55 991 17) ou à drive.nosy.boraha@gmail.com et nous réserverons votre voiture pour vous.",
    "confirm.holdNote":
      "Vos dates sont bloquées pendant 24 heures. Les réservations non payées sont libérées automatiquement.",
    "confirm.payNow": "Payer maintenant",
    "confirm.backHome": "Retour à l’accueil",
    "payment.successTitle": "Paiement reçu — merci !",
    "payment.successMessage":
      "Votre réservation est confirmée. Un e-mail de confirmation avec tous les détails est en route.",
    "payment.cancelledTitle": "Paiement non finalisé",
    "payment.cancelledMessage":
      "Votre réservation n’est pas encore confirmée. Vous pouvez encore payer avec le lien reçu par e-mail, dans les 24 heures suivant la réservation.",
  },
} as const;

export type MessageKey = keyof (typeof dictionaries)["en"];

export function translate(
  locale: Locale,
  key: MessageKey,
  params?: Record<string, string | number>
): string {
  let text: string = dictionaries[locale][key] ?? dictionaries.en[key] ?? key;
  if (params) {
    for (const [name, value] of Object.entries(params)) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
  }
  return text;
}

export function localeTag(locale: Locale): string {
  return locale === "fr" ? "fr-FR" : "en-US";
}
