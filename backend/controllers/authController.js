// backend/controllers/authController.js

import User from "../models/User.js";
import { comparePassword } from "../utils/comparePassword.js";
import generateToken from "../utils/generationToken.js";
import { hashPassword } from "../utils/hashPassword.js";

// -----------------------------
// 🔐 REGISTER
// -----------------------------
export const registerUser = async (req, res) => {
  try {
    const { email, password, pseudo } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "Email et mot de passe requis." });
    }

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      return res.status(400).json({ message: "Utilisateur déjà existant." });
    }

    const hashedPassword = await hashPassword(password);

    const user = await User.create({
      email,
      password: hashedPassword,
      pseudo,
    });

    const token = generateToken(user._id);

    res.status(201).json({
      message: "Utilisateur créé",
      token,
      user,
    });
  } catch (error) {
    console.error("Erreur registerUser:", error);
    res.status(500).json({ message: "Erreur serveur." });
  }
};

// -----------------------------
// 🔐 LOGIN
// -----------------------------
export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email }).select("+password");

    if (!user) {
      return res.status(401).json({ message: "Utilisateur introuvable." });
    }
    if (!user.password) {
      console.log("❌ PASSWORD ABSENT EN DB :", user);
      return res.status(500).json({ message: "Password manquant en base" });
}
    const isMatch = await comparePassword(password, user.password);

    if (!isMatch) {
      return res.status(401).json({ message: "Mot de passe incorrect." });
    }

    const token = generateToken(user._id);

    res.status(200).json({
      message: "Connexion réussie",
      token,
      user,
    });
  } catch (error) {
    console.error("Erreur loginUser:", error);
    res.status(500).json({ message: "Erreur serveur." });
  }
};

// -----------------------------
// 👤 GET PROFILE (optionnel mais pro)
// -----------------------------
export const getUserProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select("-password");

    if (!user) {
      return res.status(404).json({ message: "Utilisateur introuvable." });
    }

    res.status(200).json(user);
  } catch (error) {
    console.error("Erreur getUserProfile:", error);
    res.status(500).json({ message: "Erreur serveur." });
  }
};