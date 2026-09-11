export function notFoundHandler(_req, res) {
  res.status(404).json({ success: false, message: "Ressource introuvable." });
}

export function errorHandler(error, req, res, _next) {
  const status = Number.isInteger(error.status) ? error.status : 500;

  if (status >= 500) {
    console.error(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: "error",
        requestId: req.requestId,
        message: error.message,
        stack: process.env.NODE_ENV === "production" ? undefined : error.stack,
      })
    );
  }

  res.status(status).json({
    success: false,
    message: status >= 500 ? "Erreur interne du serveur." : error.message,
    requestId: req.requestId,
  });
}
