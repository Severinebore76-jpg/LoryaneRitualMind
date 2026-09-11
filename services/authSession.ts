import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import type { AuthenticatedUser, AuthSession } from "../types/auth";

const SESSION_STORAGE_KEY = "loryane.auth.session.v2";
const LEGACY_SESSION_STORAGE_KEY = "auth";
const listeners = new Set<() => void>();

async function readRawSession(): Promise<string | null> {
  if (Platform.OS === "web") {
    return AsyncStorage.getItem(SESSION_STORAGE_KEY);
  }

  return SecureStore.getItemAsync(SESSION_STORAGE_KEY);
}

async function writeRawSession(value: string): Promise<void> {
  if (Platform.OS === "web") {
    await AsyncStorage.setItem(SESSION_STORAGE_KEY, value);
    return;
  }

  await SecureStore.setItemAsync(SESSION_STORAGE_KEY, value, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

async function deleteRawSession(): Promise<void> {
  if (Platform.OS === "web") {
    await AsyncStorage.removeItem(SESSION_STORAGE_KEY);
    return;
  }

  await SecureStore.deleteItemAsync(SESSION_STORAGE_KEY);
}

function sanitizeUser(value: unknown): AuthenticatedUser | null {
  if (typeof value !== "object" || value === null) return null;

  const raw = value as Record<string, unknown>;
  if (typeof raw._id !== "string" || typeof raw.email !== "string") return null;

  return {
    _id: raw._id,
    loryaneId: typeof raw.loryaneId === "string" ? raw.loryaneId : "",
    email: raw.email.trim().toLowerCase(),
    pseudo: typeof raw.pseudo === "string" ? raw.pseudo : null,
    avatar: typeof raw.avatar === "string" ? raw.avatar : null,
    isFreemium: typeof raw.isFreemium === "boolean" ? raw.isFreemium : true,
    role: raw.role === "founder" ? "founder" : "user",
  };
}

function parseSession(value: string | null): AuthSession | null {
  if (!value) return null;

  try {
    const raw = JSON.parse(value) as Record<string, unknown>;
    const user = sanitizeUser(raw.user);

    if (typeof raw.token !== "string" || !raw.token || !user) return null;
    return { token: raw.token, user };
  } catch {
    return null;
  }
}

async function migrateLegacySession(): Promise<AuthSession | null> {
  const legacyValue = await AsyncStorage.getItem(LEGACY_SESSION_STORAGE_KEY);
  const session = parseSession(legacyValue);

  if (session) {
    await writeRawSession(JSON.stringify(session));
  }

  await AsyncStorage.removeItem(LEGACY_SESSION_STORAGE_KEY);
  return session;
}

export async function readAuthSession(): Promise<AuthSession | null> {
  const rawSession = await readRawSession();
  const session = parseSession(rawSession);

  if (session) return session;
  if (rawSession) await deleteRawSession();

  return migrateLegacySession();
}

export async function saveAuthSession(session: AuthSession): Promise<void> {
  const user = sanitizeUser(session.user);
  if (!session.token || !user) {
    throw new Error("Session invalide.");
  }

  await writeRawSession(JSON.stringify({ token: session.token, user }));
  notifyListeners();
}

export async function updateStoredUser(
  user: AuthenticatedUser,
  notify = false
): Promise<void> {
  const session = await readAuthSession();
  if (!session) return;
  const safeUser = sanitizeUser(user);
  if (!safeUser) throw new Error("Profil utilisateur invalide.");

  await writeRawSession(JSON.stringify({ token: session.token, user: safeUser }));
  if (notify) notifyListeners();
}

export async function clearAuthSession(): Promise<void> {
  await Promise.all([
    deleteRawSession(),
    AsyncStorage.removeItem(LEGACY_SESSION_STORAGE_KEY),
  ]);
  notifyListeners();
}

export async function getAuthToken(): Promise<string> {
  const session = await readAuthSession();
  if (!session) throw new Error("Authentification requise.");
  return session.token;
}

export function subscribeToAuthSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notifyListeners() {
  listeners.forEach((listener) => listener());
}
