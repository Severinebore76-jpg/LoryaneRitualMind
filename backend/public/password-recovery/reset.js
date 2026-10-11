"use strict";
(() => {
  const form = document.getElementById("reset-form");
  const status = document.getElementById("status");
  const intro = document.getElementById("intro");
  const button = document.getElementById("submit");
  let token = new URLSearchParams(window.location.hash.slice(1)).get("token");
  // Remove the token from the visible address and browser history before any request.
  window.history.replaceState(null, "", window.location.pathname);
  const invalid = "Ce lien est invalide ou a expiré. Demande un nouveau lien depuis « Mot de passe oublié » dans l’application.";
  if (!/^[a-f0-9]{64}$/.test(token || "")) {
    status.textContent = invalid;
    intro.hidden = true;
    return;
  }
  form.hidden = false;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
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
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }), credentials: "omit", redirect: "error", signal: controller.signal,
      });
      const payload = await response.json();
      if (!response.ok) {
        status.textContent = payload.message || "Impossible de modifier le mot de passe. Réessaie.";
        if (response.status === 400 && !payload.message?.includes("caractères")) {
          token = null;
          form.reset();
          form.hidden = true;
          intro.hidden = true;
        }
        return;
      }
      token = null;
      form.reset();
      form.hidden = true;
      intro.hidden = true;
      document.getElementById("help").hidden = true;
      document.querySelector("h1").textContent = "Mot de passe modifié";
      status.textContent = "Tu peux maintenant retourner dans l’application Loryane et te connecter avec ton nouveau mot de passe.";
    } catch {
      status.textContent = "La connexion au service est impossible. Vérifie ta connexion puis réessaie.";
    } finally {
      window.clearTimeout(timeout);
      button.disabled = false;
      button.textContent = "Enregistrer mon mot de passe";
    }
  });
})();
