import dotenv from "dotenv";
import mongoose from "mongoose";

import connectDB from "../config/db.js";
import { ensureFounderAccess } from "../services/founderAccess.js";
import { normalizeEmail } from "../utils/accountValidation.js";

dotenv.config();

async function grantFounderRole() {
  const mongoUri = process.env.MONGO_URI?.trim();
  const founderEmail = normalizeEmail(process.env.FOUNDER_EMAIL);
  if (!mongoUri) throw new Error("MONGO_URI est obligatoire.");

  await connectDB(mongoUri);
  await ensureFounderAccess(founderEmail);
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
