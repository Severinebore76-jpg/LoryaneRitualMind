import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import expressRateLimit from "express-rate-limit";
import helmet from "helmet";
import morgan from "morgan";
import { pathToFileURL } from "node:url";

import connectDB from "./config/db.js";
import { loadEnvironment } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middlewares/errorHandler.js";
import authRoutes from "./routes/authRoutes.js";
import messagesRoutes from "./routes/messages.js";
import ritualsRoutes from "./routes/rituals.js";

dotenv.config();

const config = loadEnvironment();
const app = express();

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(helmet());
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
app.use(morgan(config.isProduction ? "combined" : "dev"));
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

app.get("/api/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

app.use(notFoundHandler);
app.use(errorHandler);

export async function startServer() {
  await connectDB(config.mongoUri);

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
