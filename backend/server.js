import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import expressRateLimit from "express-rate-limit";
import helmet from "helmet";
import mongoose from "mongoose";
import morgan from "morgan";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

import connectDB from "./config/db.js";
import { loadEnvironment } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middlewares/errorHandler.js";
import authRoutes from "./routes/authRoutes.js";
import messagesRoutes from "./routes/messages.js";
import ritualsRoutes from "./routes/rituals.js";
import { ensureFounderAccess } from "./services/founderAccess.js";

dotenv.config();

const require = createRequire(import.meta.url);
const { version: serviceVersion } = require("./package.json");
const config = loadEnvironment();
const app = express();

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(helmet());
app.use((req, res, next) => {
  req.requestId = randomUUID();
  res.set("X-Request-Id", req.requestId);
  next();
});
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || config.corsOrigins.has(origin)) {
        callback(null, true);
        return;
      }

      const error = new Error("Origine non autorisée.");
      error.status = 403;
      callback(error);
    },
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  })
);
app.use(express.json({ limit: "32kb", strict: true }));
if (config.isProduction) {
  app.use(
    morgan((tokens, req, res) =>
      JSON.stringify({
        timestamp: new Date().toISOString(),
        requestId: req.requestId,
        method: tokens.method(req, res),
        path: tokens.url(req, res),
        status: Number(tokens.status(req, res)),
        responseTimeMs: Number(tokens["response-time"](req, res)),
      })
    )
  );
} else {
  app.use(morgan("dev"));
}

app.get("/api/health", (_req, res) => {
  const databaseConnected = mongoose.connection.readyState === 1;

  res.set("Cache-Control", "no-store");
  return res.status(databaseConnected ? 200 : 503).json({
    status: databaseConnected ? "ok" : "degraded",
    service: "loryane-api",
    version: serviceVersion,
    database: databaseConnected ? "connected" : "unavailable",
  });
});

app.use(
  "/api",
  expressRateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  })
);

app.use("/api/auth", authRoutes);
app.use("/api/messages", messagesRoutes);
app.use("/api/rituals", ritualsRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export async function startServer() {
  await connectDB(config.mongoUri);

  if (config.founderEmail) {
    try {
      await ensureFounderAccess(config.founderEmail);
      console.log(`Accès fondatrice vérifié pour ${config.founderEmail}.`);
    } catch (error) {
      console.warn(`Accès fondatrice non attribué : ${error.message}`);
    }
  }

  const server = app.listen(config.port, "0.0.0.0", () => {
    console.log(`Serveur Loryane démarré sur le port ${config.port}`);
  });

  const shutdown = (signal) => {
    console.log(`${signal} reçu, arrêt du serveur.`);
    server.close(() => process.exit(0));
  };

  process.once("SIGTERM", () => shutdown("SIGTERM"));
  process.once("SIGINT", () => shutdown("SIGINT"));

  return server;
}

const isDirectExecution =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  startServer().catch((error) => {
    console.error("Impossible de démarrer le serveur :", error.message);
    process.exitCode = 1;
  });
}

export default app;
