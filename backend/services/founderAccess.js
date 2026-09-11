import User from "../models/User.js";
import { normalizeEmail } from "../utils/accountValidation.js";
import { ensureUserIdentity } from "../utils/ensureUserIdentity.js";

export async function ensureFounderAccess(email) {
  const founderEmail = normalizeEmail(email);
  const user = await User.findOne({ email: founderEmail });

  if (!user) {
    throw new Error(`Aucun compte ne correspond à ${founderEmail}.`);
  }

  await ensureUserIdentity(user);
  if (user.role !== "founder") {
    user.role = "founder";
    await user.save({ validateModifiedOnly: true });
  }

  return user;
}
