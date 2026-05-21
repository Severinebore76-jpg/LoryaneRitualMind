// backend/middlewares/authMiddleware.js

import jwt from "jsonwebtoken";
import User from "../models/User.js";

export const protect = async (req, res, next) => {
  try {
    let token;

    // -----------------------------
    // 🔐 RÉCUP TOKEN
    // -----------------------------
    if (req.headers.authorization?.startsWith("Bearer")) {
      token = req.headers.authorization.split(" ")[1];
    }

    if (!token) {
      return res.status(401).json({ message: "Token manquant." });
    }

    // -----------------------------
    // 🔓 VERIFY TOKEN
    // -----------------------------
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // -----------------------------
    // 👤 RÉCUP USER COMPLET
    // -----------------------------
    const user = await User.findById(decoded.id).select("-password");

    if (!user) {
      return res.status(401).json({ message: "Utilisateur introuvable." });
    }

    req.user = user;

    next();

  } catch (error) {
    console.error("Erreur authMiddleware :", error);
    res.status(401).json({ message: "Token invalide." });
  }
};

export default protect;