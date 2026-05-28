import AsyncStorage from "@react-native-async-storage/async-storage";

const API_URL = "https://loryaneritualmind.onrender.com/api";

export async function login(email: string, password: string) {
  const res = await fetch(`${API_URL}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, password }),
  });

  if (!res.ok) {
    throw new Error("Erreur login");
  }

  return res.json();
}

export async function register(email: string, password: string, pseudo: string) {
  const res = await fetch(`${API_URL}/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      password,
      pseudo,
    }),
  });

  if (!res.ok) {
    throw new Error("Erreur register");
  }

  return res.json();
}
export async function updateProfile(pseudo: string, email: string) {
  const storedAuth = await AsyncStorage.getItem("auth");

  if (!storedAuth) {
    throw new Error("Non authentifié");
  }

  const { token } = JSON.parse(storedAuth);

  const res = await fetch(`${API_URL}/auth/profile`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`, // 🔐 CRITIQUE
    },
    body: JSON.stringify({
      pseudo,
      email,
    }),
  });

  if (!res.ok) {
    throw new Error("Erreur update profile");
  }

  return res.json();
}
export async function getTodayRitual() {
  const response = await fetch(`${API_URL}/rituals/today`);

  if (!response.ok) {
    throw new Error("Erreur récupération rituel");
  }

  return response.json();
}