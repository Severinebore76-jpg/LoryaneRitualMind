import { createHash, randomBytes } from "node:crypto";
import User from "../models/User.js";
import { hashPassword } from "../utils/hashPassword.js";
import { validatePassword } from "../utils/accountValidation.js";
import { createRecoveryMailer, passwordChangedMail, RecoveryUnavailableError, resetPasswordMail } from "./recoveryMail.js";

export const RECOVERY_MESSAGE = "Si un compte correspond à cette adresse, vous recevrez un lien pour réinitialiser votre mot de passe. Vérifiez aussi vos courriers indésirables.";
export const RESET_MESSAGE = "Votre mot de passe a été modifié. Vous pouvez vous reconnecter dans l’application.";
export const INVALID_RESET_MESSAGE = "Ce lien est invalide ou a expiré. Demandez un nouveau lien depuis « Mot de passe oublié » dans l’application.";
const TOKEN_PATTERN = /^[a-f0-9]{64}$/;
export const tokenDigest = (token) => createHash("sha256").update(token).digest("hex");

export class InvalidResetTokenError extends Error {
  constructor() { super(INVALID_RESET_MESSAGE); this.name = "InvalidResetTokenError"; }
}

export function createPasswordRecoveryService({ users = User, mailer = createRecoveryMailer(), now = Date.now, random = randomBytes, hash = hashPassword, responseDelayMs = 300, log = (event) => console.warn(event) } = {}) {
  // Bounded background processing makes the response independent of account lookup and mail delivery.
  // Requests are processed in arrival order: a later link invalidates every earlier link.
  let tail = Promise.resolve();
  let pendingCount = 0;
  let accepting = true;
  function assertAccepting() {
    if (!accepting) throw new RecoveryUnavailableError();
  }
  function enqueue(job) {
    if (pendingCount >= 25) throw new RecoveryUnavailableError();
    pendingCount += 1;
    const next = tail.then(job).catch(() => { log("password_recovery_delivery_failed"); }).finally(() => { pendingCount -= 1; });
    tail = next;
  }
  async function issue(email) {
    const token = random(32).toString("hex");
    const digest = tokenDigest(token);
    const user = await users.findOneAndUpdate({ email }, {
      $set: { passwordResetHash: digest, passwordResetExpiresAt: new Date(now() + 20 * 60_000) },
    }, { new: true, runValidators: true });
    if (!user) return;
    const url = `${mailer.origin}/api/auth/reset-password#token=${token}`;
    try {
      await mailer.send(resetPasswordMail(user.email, url));
    } catch {
      // Do not leave a newly issued unusable link active; never invalidate a more recent request.
      await users.updateOne({ _id: user._id, passwordResetHash: digest }, { $unset: { passwordResetHash: "", passwordResetExpiresAt: "" } });
      throw new RecoveryUnavailableError();
    }
  }
  return {
    async request(email) {
      assertAccepting();
      await mailer.ensureReady();
      // A shutdown may begin while the provider readiness check is in flight.
      assertAccepting();
      enqueue(() => issue(email));
      await new Promise((resolve) => setTimeout(resolve, responseDelayMs));
      return RECOVERY_MESSAGE;
    },
    async reset(token, rawPassword) {
      assertAccepting();
      if (typeof token !== "string" || !TOKEN_PATTERN.test(token)) throw new InvalidResetTokenError();
      const password = validatePassword(rawPassword);
      const encrypted = await hash(password);
      // The token check, password change, single-use removal and session revocation are one atomic update.
      const user = await users.findOneAndUpdate({ passwordResetHash: tokenDigest(token), passwordResetExpiresAt: { $gt: new Date(now()) } }, {
        $set: { password: encrypted },
        $inc: { tokenVersion: 1 },
        $unset: { passwordResetHash: "", passwordResetExpiresAt: "" },
      }, { new: true, runValidators: true });
      if (!user) throw new InvalidResetTokenError();
      try { enqueue(() => mailer.send(passwordChangedMail(user.email))); } catch { log("password_change_notification_failed"); }
      return RESET_MESSAGE;
    },
    stopAccepting() { accepting = false; },
    async waitForIdle() {
      let observed;
      do {
        observed = tail;
        await observed;
      } while (observed !== tail);
    },
  };
}
