export function notFoundHandler(_req, res) {
  res.status(404).json({ success: false, message: "Ressource introuvable." });
}

export function errorHandler(error, _req, res, _next) {
  const status = Number.isInteger(error.status) ? error.status : 500;

  if (status >= 500) {
    console.error("Erreur API :", error.stack ?? error.message);
  }

  res.status(status).json({
    success: false,
    message: status >= 500 ? "Erreur interne du serveur." : error.message,
  });
}

export default errorHandler;
