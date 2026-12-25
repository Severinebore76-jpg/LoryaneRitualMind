const ENTITLEMENT_ID = "Loryane Ritual Mind Pro";
const CACHE_DURATION_MS = 5 * 60 * 1000;
const entitlementCache = new Map();

export function isEntitlementActive(entitlement, now = Date.now()) {
  if (!entitlement || typeof entitlement !== "object") return false;
  if (entitlement.expires_date === null) return true;
  if (typeof entitlement.expires_date !== "string") return false;

  const expiresAt = Date.parse(entitlement.expires_date);
  return Number.isFinite(expiresAt) && expiresAt > now;
}

export async function hasRevenueCatPremium(loryaneId, { fresh = false } = {}) {
  const cached = entitlementCache.get(loryaneId);
  if (!fresh && cached && cached.validUntil > Date.now()) return cached.isPremium;

  const secret = process.env.REVENUECAT_SECRET_API_KEY?.trim();
  if (!secret) {
    throw new Error("REVENUECAT_SECRET_API_KEY manquante.");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5_000);

  try {
    const response = await fetch(
      `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(loryaneId)}`,
      {
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${secret}`,
        },
        signal: controller.signal,
      }
    );

    if (response.status === 404) return cache(loryaneId, false);
    if (!response.ok) {
      throw new Error(`RevenueCat a répondu avec le statut ${response.status}.`);
    }

    const payload = await response.json();
    const entitlement = payload?.subscriber?.entitlements?.[ENTITLEMENT_ID];
    return cache(loryaneId, isEntitlementActive(entitlement));
  } finally {
    clearTimeout(timeout);
  }
}

export async function deleteRevenueCatCustomer(...identifiers) {
  const secret = process.env.REVENUECAT_SECRET_API_KEY?.trim();
  if (!secret) {
    throw new Error("REVENUECAT_SECRET_API_KEY manquante.");
  }

  for (const identifier of new Set(identifiers.filter(Boolean))) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5_000);
    let response;

    try {
      response = await fetch(
        `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(identifier)}`,
        {
          method: "DELETE",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${secret}`,
            "Content-Type": "application/json",
          },
          signal: controller.signal,
        }
      );
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok && response.status !== 404) {
      const error = new Error(`Suppression RevenueCat impossible (${response.status}).`);
      error.status = 502;
      throw error;
    }
    entitlementCache.delete(identifier);
  }
}

function cache(loryaneId, isPremium) {
  entitlementCache.set(loryaneId, {
    isPremium,
    validUntil: Date.now() + CACHE_DURATION_MS,
  });
  return isPremium;
}
