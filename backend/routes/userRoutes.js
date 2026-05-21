// backend/routes/userRoutes.js
import express from "express";
import {
  getUserProfile,
  registerUser,
} from "../controllers/userController.js";

const router = express.Router();

// Création compte freemium
router.post("/", registerUser);

// Récupérer un profil par id
router.get("/:id", getUserProfile);

export default router;
