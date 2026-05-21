import bcrypt from "bcryptjs";

export const comparePassword = async (enteredPassword, hashedPassword) => {
  if (!enteredPassword || !hashedPassword) {
    console.log("❌ comparePassword ERROR:", {
      enteredPassword,
      hashedPassword,
    });
    return false;
  }

  return await bcrypt.compare(enteredPassword, hashedPassword);
};