import User from "../models/User.js";
import {
  AccountInputError,
  isDuplicateKeyError,
  normalizeEmail,
  normalizePseudo,
  validatePassword,
} from "../utils/accountValidation.js";
import { comparePassword } from "../utils/comparePassword.js";
import { ensureUserIdentity } from "../utils/ensureUserIdentity.js";
import { deleteRevenueCatCustomer } from "../services/revenueCat.js";
import generateToken from "../utils/generationToken.js";
import { hashPassword } from "../utils/hashPassword.js";

function publicUser(user) {
  return {
    _id: user._id,
    loryaneId: user.loryaneId,
    email: user.email,
    pseudo: user.pseudo,
    avatar: user.avatar,
    isFreemium: user.isFreemium,
    role: user.role ?? "user",
  };
}

function handleAccountError(error, res, next) {
  if (error instanceof AccountInputError) {
    res.status(400).json({ message: error.message });
    return;
  }

  if (isDuplicateKeyError(error)) {
    res.status(409).json({ message: "Cette adresse e-mail est déjà utilisée." });
    return;
  }

  next(error);
}

export async function registerUser(req, res, next) {
  try {
    const email = normalizeEmail(req.body?.email);
    const password = validatePassword(req.body?.password);
    const pseudo = normalizePseudo(req.body?.pseudo);

    if (await User.exists({ email })) {
      return res.status(409).json({ message: "Cette adresse e-mail est déjà utilisée." });
    }

    const user = await User.create({
      email,
      password: await hashPassword(password),
      pseudo,
    });

    return res.status(201).json({
      message: "Utilisateur créé.",
      token: generateToken(user._id, user.tokenVersion ?? 0),
      user: publicUser(user),
    });
  } catch (error) {
    handleAccountError(error, res, next);
  }
}

export async function loginUser(req, res, next) {
  try {
    const email = normalizeEmail(req.body?.email);
    const password =
      typeof req.body?.password === "string" ? req.body.password : "";
    const user = await User.findOne({ email }).select("+password +tokenVersion");

    if (!user?.password || !(await comparePassword(password, user.password))) {
      return res.status(401).json({ message: "Identifiants incorrects." });
    }

    await ensureUserIdentity(user);

    return res.status(200).json({
      message: "Connexion réussie.",
      token: generateToken(user._id, user.tokenVersion ?? 0),
      user: publicUser(user),
    });
  } catch (error) {
    handleAccountError(error, res, next);
  }
}

export function getUserProfile(req, res) {
  return res.status(200).json(publicUser(req.user));
}

export async function updateUserProfile(req, res, next) {
  try {
    const update = {};

    if (req.body?.email !== undefined) {
      const email = normalizeEmail(req.body.email);
      if (req.user.role === "founder" && email !== req.user.email) {
        return res.status(403).json({
          message:
            "L’adresse du compte fondatrice est protégée. Modifiez-la depuis l’administration sécurisée.",
        });
      }
      update.email = email;
    }
    if (req.body?.pseudo !== undefined) {
      update.pseudo = normalizePseudo(req.body.pseudo);
    }

    if (Object.keys(update).length === 0) {
      return res.status(400).json({ message: "Aucune modification valide." });
    }

    // A link delivered to the previous address must stop working when the address changes.
    const accountUpdate = update.email !== undefined
      ? { $set: update, $unset: { passwordResetHash: "", passwordResetExpiresAt: "" } }
      : update;
    const user = await User.findByIdAndUpdate(req.user._id, accountUpdate, {
      new: true,
      runValidators: true,
    });

    if (!user) {
      return res.status(404).json({ message: "Utilisateur introuvable." });
    }

    return res.status(200).json({
      message: "Profil mis à jour.",
      user: publicUser(user),
    });
  } catch (error) {
    handleAccountError(error, res, next);
  }
}

export async function deleteUserProfile(req, res, next) {
  try {
    if (req.user.role === "founder") {
      return res.status(403).json({
        message: "Le compte fondatrice ne peut pas être supprimé depuis l’application.",
      });
    }

    await deleteRevenueCatCustomer(req.user.loryaneId, req.user.email);
    await User.deleteOne({ _id: req.user._id });
    return res.status(204).send();
  } catch (error) {
    next(error);
  }
}
