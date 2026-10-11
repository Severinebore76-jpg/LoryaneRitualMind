import nodemailer from "nodemailer";
import { normalizeEmail } from "../utils/accountValidation.js";

export class RecoveryUnavailableError extends Error {
  constructor() {
    super("La récupération du mot de passe est temporairement indisponible. Réessayez plus tard.");
    this.name = "RecoveryUnavailableError";
  }
}

const DEFAULT_ORIGIN = "https://loryaneritualmind.onrender.com";

export function loadRecoveryMailConfiguration(environment = process.env) {
  const apiKey = environment.BREVO_API_KEY?.trim();
  const rawFrom = environment.EMAIL_FROM_ADDRESS?.trim();
  const senderName = environment.EMAIL_FROM_NAME?.trim() || "Loryane";
  let origin;
  try {
    const parsed = new URL(environment.PUBLIC_API_ORIGIN?.trim() || DEFAULT_ORIGIN);
    const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
    if (parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== "/" ||
        (parsed.protocol !== "https:" && !(environment.NODE_ENV !== "production" && isLocal && parsed.protocol === "http:"))) {
      throw new Error("Invalid origin");
    }
    origin = parsed.origin;
  } catch {
    throw new Error("PUBLIC_API_ORIGIN doit être une origine HTTPS de confiance, sans chemin.");
  }
  let from = null;
  if (rawFrom) from = normalizeEmail(rawFrom);
  if (senderName.length > 100 || /[\r\n]/.test(senderName)) {
    throw new Error("EMAIL_FROM_NAME invalide.");
  }
  let smtp = null;
  if (environment.MAILER_DSN?.trim()) {
    try {
      const dsn = new URL(environment.MAILER_DSN.trim());
      if (!["smtp:", "smtps:"].includes(dsn.protocol) || !dsn.hostname || !dsn.username || !dsn.password) throw new Error("Invalid SMTP");
      const port = Number(dsn.port || (dsn.protocol === "smtps:" ? 465 : 587));
      if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid port");
      smtp = { host: dsn.hostname, port, secure: dsn.protocol === "smtps:" || port === 465,
        auth: { user: decodeURIComponent(dsn.username), pass: decodeURIComponent(dsn.password) },
        requireTLS: true, connectionTimeout: 8_000, greetingTimeout: 8_000, socketTimeout: 8_000,
        tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
      };
    } catch { throw new Error("MAILER_DSN doit être une configuration SMTP valide avec authentification."); }
  }
  return { apiKey, smtp, from, senderName, origin, configured: Boolean(from && (apiKey || smtp)) };
}

export function createRecoveryMailer({ configuration = loadRecoveryMailConfiguration(), fetch = globalThis.fetch, now = Date.now, createTransport = nodemailer.createTransport } = {}) {
  let readyUntil = 0;
  let pendingVerification;
  const smtpTransport = !configuration.apiKey && configuration.smtp ? createTransport(configuration.smtp) : null;
  async function api(path, options = {}) {
    const response = await fetch(`https://api.brevo.com/v3/${path}`, {
      ...options,
      headers: { "api-key": configuration.apiKey, accept: "application/json", "Content-Type": "application/json" },
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) throw new RecoveryUnavailableError();
    // Never surface provider response bodies: they can contain addresses or credentials.
    return response;
  }
  return {
    configured: configuration.configured,
    origin: configuration.origin,
    async ensureReady() {
      if (!configuration.configured) throw new RecoveryUnavailableError();
      if (readyUntil > now()) return;
      if (!pendingVerification) {
        const verification = smtpTransport ? smtpTransport.verify() : api("account").then(async (response) => {
          const account = await response.json();
          if (account.relay?.enabled !== true) throw new RecoveryUnavailableError();
        });
        pendingVerification = verification.then(() => { readyUntil = now() + 60_000; }).finally(() => { pendingVerification = undefined; });
      }
      try { await pendingVerification; } catch { throw new RecoveryUnavailableError(); }
    },
    async send({ to, subject, text, html }) {
      if (!configuration.configured) throw new RecoveryUnavailableError();
      if (smtpTransport) {
        await smtpTransport.sendMail({ from: { address: configuration.from, name: configuration.senderName }, to, subject, text, html, disableFileAccess: true, disableUrlAccess: true });
        return;
      }
      await api("smtp/email", {
        method: "POST",
        body: JSON.stringify({
          sender: { email: configuration.from, name: configuration.senderName },
          to: [{ email: to }], subject, textContent: text, htmlContent: html,
          headers: { "X-Mailin-custom": "password-recovery" },
        }),
      });
    },
  };
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character]));
}

export function resetPasswordMail(to, resetUrl) {
  return {
    to, subject: "Loryane — Réinitialiser votre mot de passe",
    text: `Vous avez demandé à réinitialiser votre mot de passe Loryane.\n\nOuvrez ce lien valable 20 minutes :\n${resetUrl}\n\nLe lien ne peut être utilisé qu’une fois. Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail : votre mot de passe reste inchangé.`,
    html: `<html lang="fr"><body><h1>Votre mot de passe Loryane</h1><p>Vous avez demandé à réinitialiser votre mot de passe.</p><p>Ouvrez ce lien dans votre navigateur, ou copiez-le dans sa barre d’adresse :</p><p style="overflow-wrap:anywhere"><code>${escapeHtml(resetUrl)}</code></p><p>Ce lien est valable 20 minutes et ne peut être utilisé qu’une fois.</p><p>Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail : votre mot de passe reste inchangé.</p></body></html>`,
  };
}

export function passwordChangedMail(to) {
  const text = "Votre mot de passe Loryane a été modifié. Pour votre sécurité, les anciennes sessions ont été fermées. Vous pouvez vous reconnecter dans l’application avec votre nouveau mot de passe. Si vous n’êtes pas à l’origine de cette modification, demandez immédiatement un nouveau lien via « Mot de passe oublié ».";
  return { to, subject: "Loryane — Votre mot de passe a été modifié", text, html: `<html lang="fr"><body><h1>Mot de passe modifié</h1><p>${text}</p></body></html>` };
}
