"use strict";
(() => {
  const form = document.getElementById("reset-form");
  const status = document.getElementById("status");
  const intro = document.getElementById("intro");
  const help = document.getElementById("help");
  const button = document.getElementById("submit");
  const requestSection = document.getElementById("request-section");
  const requestForm = document.getElementById("request-form");
  const requestButton = document.getElementById("request-submit");
  const requestStatus = document.getElementById("request-status");
  let token = new URLSearchParams(window.location.hash.slice(1)).get("token");
  // Keep the secret only in memory, never in the address, history or browser storage.
  window.history.replaceState(null, "", window.location.pathname);

  function offerNewLink(message) {
    status.textContent = message;
    form.reset();
    form.hidden = true;
    intro.hidden = true;
    help.hidden = true;
    requestSection.hidden = false;
    document.querySelector("h1").textContent = "Retrouver ton compte";
  }

  async function postJSON(path, payload) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await fetch(path, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload), credentials: "omit", redirect: "error", signal: controller.signal,
      });
      return { response, payload: await response.json() };
    } finally {
      window.clearTimeout(timeout);
    }
  }

  requestForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (requestButton.disabled) return;
    const email = document.getElementById("request-email").value.trim().toLowerCase();
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      requestStatus.textContent = "Renseigne une adresse e-mail complète.";
      return;
    }
    requestButton.disabled = true;
    requestButton.textContent = "Envoi…";
    requestStatus.textContent = "";
    try {
      const { response, payload } = await postJSON("/api/auth/forgot-password", { email });
      if (!response.ok) {
        requestStatus.textContent = payload.message || "Impossible de demander un nouveau lien. Réessaie plus tard.";
        return;
      }
      requestStatus.textContent = payload.message || "Si un compte correspond à cette adresse, tu recevras un lien pour réinitialiser ton mot de passe. Vérifie aussi tes courriers indésirables.";
    } catch {
      requestStatus.textContent = "La connexion au service est impossible. Vérifie ta connexion puis réessaie.";
    } finally {
      requestButton.disabled = false;
      requestButton.textContent = "Recevoir un nouveau lien";
    }
  });

  if (!/^[a-f0-9]{64}$/.test(token || "")) {
    token = null;
    offerNewLink("Le lien est absent ou incomplet. Rouvre le lien du dernier e-mail reçu, ou demande un nouveau lien ci-dessous.");
    return;
  }
  form.hidden = false;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    const password = document.getElementById("password").value;
    const confirmation = document.getElementById("confirmation").value;
    if (password !== confirmation) {
      status.textContent = "Les deux mots de passe ne correspondent pas.";
      return;
    }
    if (password.length < 10 || password.length > 128) {
      status.textContent = "Le mot de passe doit contenir entre 10 et 128 caractères.";
      return;
    }
    button.disabled = true;
    button.textContent = "Enregistrement…";
    status.textContent = "";
    try {
      const { response, payload } = await postJSON("/api/auth/reset-password", { token, password });
      if (!response.ok) {
        status.textContent = payload.message || "Impossible de modifier le mot de passe. Réessaie.";
        if (response.status === 400 && !payload.message?.includes("caractères")) {
          token = null;
          offerNewLink("Ce lien ne peut pas être utilisé. Rouvre le lien du dernier e-mail reçu, ou demande un nouveau lien ci-dessous.");
        }
        return;
      }
      token = null;
      form.reset();
      form.hidden = true;
      intro.hidden = true;
      help.hidden = true;
      requestSection.hidden = true;
      document.querySelector("h1").textContent = "Mot de passe modifié";
      status.textContent = "Tu peux maintenant retourner dans l’application Loryane et te connecter avec ton nouveau mot de passe.";
    } catch {
      status.textContent = "La connexion au service est impossible. Vérifie ta connexion puis réessaie.";
    } finally {
      button.disabled = false;
      button.textContent = "Enregistrer mon mot de passe";
    }
  });
})();
