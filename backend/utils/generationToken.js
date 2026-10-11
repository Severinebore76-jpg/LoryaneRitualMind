import jwt from "jsonwebtoken";

export default function generateToken(id, tokenVersion = 0) {
  return jwt.sign({ id: String(id), version: tokenVersion }, process.env.JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "7d",
  });
}
