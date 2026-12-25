import type { AuthenticatedUser } from "../types/auth";
import { getAuthToken } from "./authSession";

const DEFAULT_API_URL = "https://loryaneritualmind.onrender.com/api";
const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? DEFAULT_API_URL).replace(/\/$/, "");
const REQUEST_TIMEOUT_MS = 12_000;

type RequestOptions = RequestInit & { authenticated?: boolean };

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
}

export type DailyContent = {
  day?: number;
  month?: string;
  message: string;
  stone: string | null;
  essential_oil: string | null;
  symbol: string | null;
  fallback?: boolean;
};

export type Ritual2027Details = {
  title: string;
  reflection: string;

  duration_minutes: {
    min: number;
    max: number;
  };

  stone_description?: string;
  essential_oil_description?: string;
  symbol_description?: string;

  accessories: string[];
  banner_id?: string;

  emotional_anchor: string;
  daily_action: string;

  audio?: {
    track_id: string;
  };
};

export type Ritual = DailyContent & {
  day: number;
  ritual: string;
  details_2027?: Ritual2027Details;
};

export type TodayRitualResponse = {
  success: true;
  day: number;
  month: string;
  ritual: Ritual;
};

type AuthResponse = {
  token: string;
  user: AuthenticatedUser;
};

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const headers = new Headers(options.headers);
    headers.set("Accept", "application/json");

    if (options.body) headers.set("Content-Type", "application/json");
    if (options.authenticated) {
      try {
        headers.set("Authorization", `Bearer ${await getAuthToken()}`);
      } catch {
        throw new ApiError("Connectez-vous pour continuer.", 401);
      }
    }

    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    });

    if (response.status === 204) return undefined as T;

    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const message =
        isRecord(payload) && typeof payload.message === "string"
          ? payload.message
          : "Le service est momentanément indisponible.";
      throw new ApiError(message, response.status);
    }

    return payload as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new ApiError("La requête a expiré. Réessayez.", 408);
    }
    throw new ApiError("Connexion au service impossible.", 0);
  } finally {
    clearTimeout(timeout);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function assertUser(value: unknown): AuthenticatedUser {
  if (
    !isRecord(value) ||
    typeof value._id !== "string" ||
    typeof value.loryaneId !== "string" ||
    typeof value.email !== "string" ||
    (value.role !== "user" && value.role !== "founder")
  ) {
    throw new ApiError("Profil utilisateur invalide.", 502);
  }

  return {
    _id: value._id,
    loryaneId: value.loryaneId,
    email: value.email.trim().toLowerCase(),
    pseudo: typeof value.pseudo === "string" ? value.pseudo : null,
    avatar: typeof value.avatar === "string" ? value.avatar : null,
    isFreemium:
      typeof value.isFreemium === "boolean" ? value.isFreemium : true,
    role: value.role,
  };
}

function assertAuthResponse(value: unknown): AuthResponse {
  if (
    !isRecord(value) ||
    typeof value.token !== "string" ||
    !value.token
  ) {
    throw new ApiError("Réponse d’authentification invalide.", 502);
  }

  return { token: value.token, user: assertUser(value.user) };
}

export async function login(email: string, password: string): Promise<AuthResponse> {
  const response = await request<unknown>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });
  return assertAuthResponse(response);
}

export async function register(
  email: string,
  password: string,
  pseudo: string
): Promise<AuthResponse> {
  const response = await request<unknown>("/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email: email.trim().toLowerCase(),
      password,
      pseudo: pseudo.trim(),
    }),
  });
  return assertAuthResponse(response);
}

export async function requestPasswordReset(email: string): Promise<string> {
  const response = await request<unknown>("/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
  if (
    !isRecord(response) ||
    typeof response.message !== "string" ||
    !response.message.trim()
  ) {
    throw new ApiError("Réponse du service de récupération invalide. Réessayez.", 502);
  }
  return response.message;
}

export async function getCurrentProfile(): Promise<AuthenticatedUser> {
  return assertUser(
    await request<unknown>("/auth/profile", { authenticated: true })
  );
}

export async function updateProfile(
  pseudo: string,
  email: string
): Promise<AuthenticatedUser> {
  const response = await request<unknown>("/auth/profile", {
    method: "PUT",
    authenticated: true,
    body: JSON.stringify({ pseudo: pseudo.trim(), email: email.trim().toLowerCase() }),
  });
  if (!isRecord(response)) {
    throw new ApiError("Réponse de profil invalide.", 502);
  }
  return assertUser(response.user);
}

export function deleteProfile(): Promise<void> {
  return request<void>("/auth/profile", {
    method: "DELETE",
    authenticated: true,
  });
}

export function getTodayMessage(): Promise<DailyContent> {
  return request<DailyContent>("/messages/today");
}

// Essai du lecteur distant. Ne jamais mémoriser le lien, même dans les favoris.
export async function requestMeditationPreview(
  owner: string | null, premium: boolean | null, month: number
): Promise<{ uri: string; validUntil: number } | null> {
  if (!__DEV__ || process.env.EXPO_PUBLIC_TEST_R2 !== "1" ||
      premium !== true || !owner?.startsWith("account.") || owner.length <= 8 ||
      !Number.isInteger(month) || month < 1 || month > 12) return null;

  const started = Date.now();
  try {
    const data = await request<unknown>("/audio/meditation", {
      method: "POST", authenticated: true,
    });
    if (!isRecord(data) || data.success !== true || data.month !== month ||
        typeof data.url !== "string" || typeof data.expiresInSeconds !== "number" ||
        !Number.isInteger(data.expiresInSeconds) || data.expiresInSeconds <= 60 ||
        data.expiresInSeconds > 1800) return null;

    // Conserver l'URL exacte du serveur pour ne pas modifier la signature.
    const expected = new RegExp(
      "^https://[a-f0-9]{32}\\.r2\\.cloudflarestorage\\.com/loryane-ritual-mind-audio/meditations/" +
      String(month).padStart(2, "0") + "_[A-Za-z]+\\.mp3\\?[^#\\s]+$"
    );
    if (!expected.test(data.url) || !/[?&]X-Amz-Signature=[a-f0-9]{64}(?:&|$)/.test(data.url)) return null;
    return { uri: data.url, validUntil: started + (data.expiresInSeconds - 30) * 1000 };
  } catch {
    // Une erreur du test audio ne doit ni effacer la session ni modifier les droits.
    return null;
  }
}
