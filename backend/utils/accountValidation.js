const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class AccountInputError extends Error {
  constructor(message) {
    super(message);
    this.name = "AccountInputError";
  }
}

export function normalizeEmail(value) {
  if (typeof value !== "string") {
    throw new AccountInputError("Adresse e-mail invalide.");
  }

  const email = value.trim().toLowerCase();
  if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) {
    throw new AccountInputError("Adresse e-mail invalide.");
  }

  return email;
}

export function validatePassword(value) {
  if (typeof value !== "string" || value.length < 10 || value.length > 128) {
    throw new AccountInputError(
      "Le mot de passe doit contenir entre 10 et 128 caractères."
    );
  }

  return value;
}

export function normalizePseudo(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  if (typeof value !== "string") {
    throw new AccountInputError("Pseudo invalide.");
  }

  const pseudo = value.trim();
  if (pseudo.length > 50) {
    throw new AccountInputError("Le pseudo ne peut pas dépasser 50 caractères.");
  }

  return pseudo || null;
}

export function isDuplicateKeyError(error) {
  return typeof error === "object" && error !== null && error.code === 11000;
}
