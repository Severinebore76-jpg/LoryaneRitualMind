import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import test from "node:test";

const script = await readFile(new URL("../public/password-recovery/reset.js", import.meta.url), "utf8");
const fakeToken = "a".repeat(64);
const neutralMessage = "Si un compte correspond à cette adresse, vous recevrez un lien pour réinitialiser votre mot de passe.";

function browser({ hash = "", response = async () => ({ ok: true, status: 202, json: async () => ({ message: neutralMessage }) }) } = {}) {
  const ids = ["reset-form", "status", "intro", "submit", "password", "confirmation", "h1", "help", "request-section", "request-form", "request-submit", "request-status", "request-email"];
  const elements = Object.fromEntries(ids.map((id) => [id, { hidden: ["reset-form", "request-section"].includes(id), value: "", textContent: "", disabled: false }]));
  const handlers = {};
  for (const id of ["reset-form", "request-form"]) elements[id].addEventListener = (name, handler) => { handlers[`${id}:${name}`] = handler; };
  elements["reset-form"].reset = () => { elements.password.value = ""; elements.confirmation.value = ""; };
  const requests = [];
  let address;
  const window = {
    location: { hash, pathname: "/api/auth/reset-password" },
    history: { replaceState: (_state, _unused, path) => { address = path; window.location.hash = ""; } },
    setTimeout, clearTimeout,
  };
  for (const storage of ["localStorage", "sessionStorage"]) Object.defineProperty(window, storage, { get() { throw new Error("Browser storage must not be used"); } });
  vm.runInNewContext(script, {
    URLSearchParams, AbortController, AbortSignal: {}, window,
    console: { log() { throw new Error("Logging must not be used"); } },
    document: { getElementById: (id) => elements[id], querySelector: () => elements.h1 },
    fetch: async (path, options) => { requests.push({ path, options }); return response(path, options); },
  });
  return { elements, requests, window, address: () => address, submit: (id) => handlers[`${id}:submit`]({ preventDefault() {} }) };
}

test("un faux lien complet ouvre les champs sans vérifier ni annoncer une expiration", () => {
  const b = browser({ hash: `#token=${fakeToken}` });
  assert.equal(b.elements["reset-form"].hidden, false);
  assert.equal(b.elements["request-section"].hidden, true);
  assert.equal(b.elements.status.textContent, "");
  assert.equal(b.requests.length, 0);
  assert.equal(b.address(), "/api/auth/reset-password");
  assert.equal(b.window.location.hash, "");
});

test("recharger la page propose le dernier e-mail ou un nouveau lien sans prétendre qu’il a expiré", () => {
  const first = browser({ hash: `#token=${fakeToken}` });
  const reload = browser({ hash: first.window.location.hash });
  assert.equal(reload.elements["reset-form"].hidden, true);
  assert.equal(reload.elements["request-section"].hidden, false);
  assert.match(reload.elements.status.textContent, /absent ou incomplet/);
  assert.match(reload.elements.status.textContent, /dernier e-mail/);
  assert.doesNotMatch(reload.elements.status.textContent, /expir|application/);
  assert.equal(reload.requests.length, 0);
});

test("un fragment malformé n’est jamais envoyé et permet de demander un nouveau lien", () => {
  const b = browser({ hash: "#token=malformed-fake-token" });
  assert.equal(b.elements["reset-form"].hidden, true);
  assert.equal(b.elements["request-section"].hidden, false);
  assert.match(b.elements.status.textContent, /absent ou incomplet/);
  assert.equal(b.requests.length, 0);
});

test("la demande de lien normalise l’adresse et conserve une réponse neutre pour chaque adresse", async () => {
  for (const email of [" KNOWN@Example.INVALID ", " Unknown@Example.INVALID "]) {
    const b = browser();
    b.elements["request-email"].value = email;
    await b.submit("request-form");
    assert.equal(b.requests.length, 1);
    assert.equal(b.requests[0].path, "/api/auth/forgot-password");
    assert.equal(b.requests[0].options.method, "POST");
    assert.deepEqual(JSON.parse(b.requests[0].options.body), { email: email.trim().toLowerCase() });
    assert.equal(b.requests[0].options.credentials, "omit");
    assert.equal(b.elements["request-status"].textContent, neutralMessage);
    assert.equal(b.elements["request-submit"].disabled, false);
  }
});

test("la demande affiche le chargement et ignore un second envoi simultané", async () => {
  let finish;
  const gate = new Promise((resolve) => { finish = resolve; });
  const b = browser({ response: async () => { await gate; return { ok: true, status: 202, json: async () => ({ message: neutralMessage }) }; } });
  b.elements["request-email"].value = "test@example.invalid";
  const first = b.submit("request-form");
  assert.equal(b.elements["request-submit"].disabled, true);
  assert.equal(b.elements["request-submit"].textContent, "Envoi…");
  await b.submit("request-form");
  assert.equal(b.requests.length, 1);
  finish();
  await first;
  assert.equal(b.elements["request-submit"].disabled, false);
  assert.equal(b.elements["request-submit"].textContent, "Recevoir un nouveau lien");
});

test("les erreurs de service et la limitation ne sont pas présentées comme un e-mail envoyé", async () => {
  for (const [status, message] of [[503, "La récupération du mot de passe est temporairement indisponible."], [429, "Trop de demandes. Réessayez dans quelques minutes."]]) {
    const b = browser({ response: async () => ({ ok: false, status, json: async () => ({ message }) }) });
    b.elements["request-email"].value = "test@example.invalid";
    await b.submit("request-form");
    assert.equal(b.elements["request-status"].textContent, message);
    assert.equal(b.elements["request-submit"].disabled, false);
    assert.doesNotMatch(b.elements["request-status"].textContent, /vous recevrez/);
  }
});

test("une adresse incomplète reste locale et une panne réseau réactive le formulaire", async () => {
  const b = browser({ response: async () => { throw new Error("Fake network failure"); } });
  b.elements["request-email"].value = "incomplete";
  await b.submit("request-form");
  assert.equal(b.requests.length, 0);
  assert.match(b.elements["request-status"].textContent, /adresse e-mail complète/);
  b.elements["request-email"].value = "test@example.invalid";
  await b.submit("request-form");
  assert.equal(b.requests.length, 1);
  assert.match(b.elements["request-status"].textContent, /connexion au service est impossible/);
  assert.equal(b.elements["request-submit"].disabled, false);
});

test("un vrai refus simulé du serveur efface les mots de passe et propose un nouveau lien sur la page", async () => {
  const b = browser({ hash: `#token=${fakeToken}`, response: async () => ({ ok: false, status: 400, json: async () => ({ message: "Ce lien est invalide ou a expiré. Demandez un nouveau lien dans l’application." }) }) });
  b.elements.password.value = "fake-new-password";
  b.elements.confirmation.value = "fake-new-password";
  await b.submit("reset-form");
  assert.equal(b.requests.length, 1);
  assert.equal(b.requests[0].path, "/api/auth/reset-password");
  assert.equal(b.elements["reset-form"].hidden, true);
  assert.equal(b.elements["request-section"].hidden, false);
  assert.equal(b.elements.password.value, "");
  assert.equal(b.elements.confirmation.value, "");
  assert.match(b.elements.status.textContent, /ne peut pas être utilisé/);
  assert.doesNotMatch(b.elements.status.textContent, /dans l’application/);
});
