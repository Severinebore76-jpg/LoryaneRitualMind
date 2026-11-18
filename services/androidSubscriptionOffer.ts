import {
  OFFER_PAYMENT_MODE,
  PACKAGE_TYPE,
  PERIOD_UNIT,
  RECURRENCE_MODE,
  type Period,
  type PricingPhase,
  type PurchasesPackage,
  type SubscriptionOption,
} from "react-native-purchases";

export const GOOGLE_SUBSCRIPTIONS_URL =
  "https://play.google.com/store/account/subscriptions";

type AndroidSubscriptionOffer = {
  option: SubscriptionOption;
  priceLabel: string;
  trialDays: 7 | null;
  terms: string;
};

function samePhase(
  left: PricingPhase | null | undefined,
  right: PricingPhase | null | undefined
): boolean {
  if (!left?.billingPeriod || !right?.billingPeriod || !left.price || !right.price) {
    return false;
  }
  return (
    left.billingPeriod.iso8601 === right.billingPeriod.iso8601 &&
    left.recurrenceMode === right.recurrenceMode &&
    left.billingCycleCount === right.billingCycleCount &&
    left.price.amountMicros === right.price.amountMicros &&
    left.price.formatted === right.price.formatted &&
    left.price.currencyCode === right.price.currencyCode &&
    left.offerPaymentMode === right.offerPaymentMode
  );
}

function isSevenDays(period: Period): boolean {
  return (
    (period.unit === PERIOD_UNIT.DAY && period.value === 7 &&
      (period.iso8601 === "P7D" || period.iso8601 === "P1W")) ||
    (period.unit === PERIOD_UNIT.WEEK && period.value === 1 && period.iso8601 === "P1W")
  );
}

/** Only expose the exact eligible Google option whose complete terms we can show. */
export function getAndroidSubscriptionOffer(
  pack: PurchasesPackage | undefined
): AndroidSubscriptionOffer | null {
  if (!pack) return null;
  const isMonthly = pack.packageType === PACKAGE_TYPE.MONTHLY;
  if (!isMonthly && pack.packageType !== PACKAGE_TYPE.ANNUAL) return null;

  const basePlan = isMonthly ? "mensuel" : "annuel";
  const storeProductId = `loryane_plus:${basePlan}`;
  const option = pack.product.defaultOption;
  if (
    !option ||
    pack.product.identifier !== storeProductId ||
    option.storeProductId !== storeProductId ||
    option.productId !== "loryane_plus" ||
    typeof option.id !== "string" ||
    option.id.split(":")[0] !== basePlan ||
    option.isPrepaid ||
    option.installmentsInfo ||
    !Array.isArray(option.pricingPhases)
  ) return null;

  const availableOption = pack.product.subscriptionOptions?.find(
    (item) => item.id === option.id && item.storeProductId === option.storeProductId
  );
  if (
    !availableOption ||
    !Array.isArray(availableOption.pricingPhases) ||
    availableOption.pricingPhases.length !== option.pricingPhases.length ||
    !availableOption.pricingPhases.every((phase, index) =>
      samePhase(phase, option.pricingPhases[index])
    )
  ) return null;

  const fullPrice = option.fullPricePhase;
  const lastPhase = option.pricingPhases[option.pricingPhases.length - 1];
  if (
    !fullPrice ||
    !lastPhase ||
    !samePhase(fullPrice, lastPhase) ||
    fullPrice.recurrenceMode !== RECURRENCE_MODE.INFINITE_RECURRING ||
    !Number.isFinite(fullPrice.price.amountMicros) ||
    fullPrice.price.amountMicros <= 0 ||
    typeof fullPrice.price.formatted !== "string" ||
    !fullPrice.price.formatted.trim() ||
    typeof fullPrice.price.currencyCode !== "string" ||
    !fullPrice.price.currencyCode.trim()
  ) return null;

  const period = fullPrice.billingPeriod;
  const correctPeriod = isMonthly
    ? period.unit === PERIOD_UNIT.MONTH && period.value === 1 && period.iso8601 === "P1M"
    : (period.unit === PERIOD_UNIT.YEAR && period.value === 1 && period.iso8601 === "P1Y") ||
      (period.unit === PERIOD_UNIT.MONTH && period.value === 12 && period.iso8601 === "P12M");
  if (!correctPeriod) return null;

  let trialDays: 7 | null = null;
  if (option.freePhase) {
    const freePhase = option.freePhase;
    const firstPhase = option.pricingPhases[0];
    if (
      option.pricingPhases.length !== 2 ||
      !samePhase(freePhase, firstPhase) ||
      !isSevenDays(freePhase.billingPeriod) ||
      freePhase.price.amountMicros !== 0 ||
      freePhase.price.currencyCode !== fullPrice.price.currencyCode ||
      freePhase.offerPaymentMode !== OFFER_PAYMENT_MODE.FREE_TRIAL ||
      freePhase.recurrenceMode !== RECURRENCE_MODE.FINITE_RECURRING ||
      freePhase.billingCycleCount !== 1
    ) return null;
    trialDays = 7;
  } else if (option.pricingPhases.length !== 1) {
    // An unknown introductory phase must not be sold with an incomplete price promise.
    return null;
  }

  const price = fullPrice.price.formatted;
  const frequency = isMonthly ? "mois" : "an";
  const billing = isMonthly
    ? `${price} facturés chaque mois.`
    : `${price} facturés en une fois chaque année.`;
  const terms = trialDays
    ? `7 jours gratuits, puis ${price} par ${frequency}. ${billing} ` +
      "Renouvellement automatique. Annule dans Google Play avant la fin de l’essai pour éviter le premier paiement."
    : `${billing} Renouvellement automatique, résiliable depuis Google Play.`;

  return { option, priceLabel: `${price} / ${frequency}`, trialDays, terms };
}
