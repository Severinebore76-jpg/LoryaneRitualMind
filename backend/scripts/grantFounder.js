import dotenv from "dotenv";
import mongoose from "mongoose";

import connectDB from "../config/db.js";
import User from "../models/User.js";
import { normalizeEmail } from "../utils/accountValidation.js";
import { ensureUserIdentity } from "../utils/ensureUserIdentity.js";

dotenv.config();

async function grantFounderRole() {
  const mongoUri = process.env.MONGO_URI?.trim();
  const founderEmail = normalizeEmail(process.env.FOUNDER_EMAIL);
  if (!mongoUri) throw new Error("MONGO_URI est obligatoire.");

  await connectDB(mongoUri);
  const user = await User.findOne({ email: founderEmail });
  if (!user) throw new Error("Aucun compte ne correspond à FOUNDER_EMAIL.");

  await ensureUserIdentity(user);
  user.role = "founder";
  await user.save({ validateModifiedOnly: true });
  console.log(`Rôle founder accordé au compte ${founderEmail}.`);
}

grantFounderRole()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
