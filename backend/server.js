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
import audioRoutes from "./routes/audio.js";
import messagesRoutes from "./routes/messages.js";
import ritualsRoutes from "./routes/rituals.js";
import { ensureFounderAccess } from "./services/founderAccess.js";
import { drainPasswordRecoveryRequests, stopPasswordRecoveryRequests } from "./controllers/passwordRecoveryController.js";

dotenv.config();

const require = createRequire(import.meta.url);
const { version: serviceVersion } = require("./package.json");
const config = loadEnvironment();
const app = express();
morgan.token("safe-path", (req) => req.originalUrl.split("?")[0]);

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
      if (!origin || config.corsOrigins.has(origin) || origin === config.publicApiOrigin) {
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
        path: req.originalUrl.split("?")[0],
        status: Number(tokens.status(req, res)),
        responseTimeMs: Number(tokens["response-time"](req, res)),
      })
    )
  );
} else {
  app.use(morgan(":method :safe-path :status :response-time ms"));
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
app.use("/api/audio", audioRoutes);
app.use("/api/messages", messagesRoutes);
app.use("/api/rituals", ritualsRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export function createGracefulShutdown({
  server,
  stopAccepting = stopPasswordRecoveryRequests,
  drain = drainPasswordRecoveryRequests,
  disconnect = () => mongoose.disconnect(),
  exit = (code) => process.exit(code),
  maxWaitMs = 25_000,
  log = (event) => console.log(event),
} = {}) {
  let completion;
  return function shutdown() {
    if (completion) return completion;
    completion = new Promise((resolve) => {
      let finished = false;
      const finish = (code, event) => {
        if (finished) return;
        finished = true;
        clearTimeout(timeout);
        log(event);
        resolve(code);
        exit(code);
      };
      // Render's default hard-stop deadline is 30 seconds; leave five seconds of margin.
      const timeout = setTimeout(() => finish(1, "server_shutdown_timeout"), maxWaitMs);
      (async () => {
        stopAccepting();
        log("server_shutdown_started");
        await new Promise((resolveClosed, reject) => {
          server.close((error) => {
            if (error && error.code !== "ERR_SERVER_NOT_RUNNING") reject(error);
            else resolveClosed();
          });
        });
        if (finished) return;
        // Closing HTTP first lets in-flight resets enqueue their change notifications.
        await drain();
        if (finished) return;
        await disconnect();
      })().then(
        () => finish(0, "server_shutdown_completed"),
        () => finish(1, "server_shutdown_failed")
      );
    });
    return completion;
  };
}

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

  const shutdown = createGracefulShutdown({ server });

  process.once("SIGTERM", () => { void shutdown(); });
  process.once("SIGINT", () => { void shutdown(); });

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
