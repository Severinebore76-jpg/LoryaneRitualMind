import jwt from "jsonwebtoken";

import User from "../models/User.js";
import { ensureUserIdentity } from "../utils/ensureUserIdentity.js";

export async function protect(req, res, next) {
  try {
    const match = req.get("authorization")?.match(/^Bearer\s+(\S+)$/i);

    if (!match) {
      return res.status(401).json({ message: "Authentification requise." });
    }

    const decoded = jwt.verify(match[1], process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });

    if (typeof decoded !== "object" || typeof decoded.id !== "string") {
      return res.status(401).json({ message: "Session invalide." });
    }

    const user = await User.findById(decoded.id).select("+tokenVersion");
    if (!user) {
      return res.status(401).json({ message: "Session invalide." });
    }

    const sessionVersion = decoded.version ?? 0;
    if (!Number.isInteger(sessionVersion) || sessionVersion < 0 || sessionVersion !== (user.tokenVersion ?? 0)) {
      return res.status(401).json({ message: "Session invalide ou expirée." });
    }

    req.user = await ensureUserIdentity(user);
    next();
  } catch {
    return res.status(401).json({ message: "Session invalide ou expirée." });
  }
}
