import bcrypt from "bcryptjs";

export function comparePassword(enteredPassword, hashedPassword) {
  if (typeof enteredPassword !== "string" || typeof hashedPassword !== "string") {
    return false;
  }

  return bcrypt.compare(enteredPassword, hashedPassword);
}
