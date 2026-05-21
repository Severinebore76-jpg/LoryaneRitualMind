// backend/routes/authRoutes.js

import express from "express";
import {
  getUserProfile,
  loginUser,
  registerUser,
} from "../controllers/authController.js";

import { updateUserProfile } from "../controllers/userController.js";
import { protect } from "../middlewares/authMiddleware.js";

const router = express.Router();

// -----------------------------
// 🔐 AUTH
// -----------------------------
router.post("/register", registerUser);
router.post("/login", loginUser);

// -----------------------------
// 👤 USER
// -----------------------------
router.get("/profile", protect, getUserProfile);
router.put("/profile", protect, updateUserProfile);

export default router;