import { AccountInputError, normalizeEmail } from "../utils/accountValidation.js";
import { createPasswordRecoveryService, InvalidResetTokenError } from "../services/passwordRecovery.js";
import { RecoveryUnavailableError } from "../services/recoveryMail.js";

let defaultService;
let stopping = false;

function getDefaultService() {
  defaultService ??= createPasswordRecoveryService();
  if (stopping) defaultService.stopAccepting();
  return defaultService;
}

export function stopPasswordRecoveryRequests() {
  stopping = true;
  defaultService?.stopAccepting();
}

export async function drainPasswordRecoveryRequests() {
  await defaultService?.waitForIdle();
}

export function createPasswordRecoveryHandlers(service) {
  // Environment files are loaded by server.js after module imports; construct lazily.
  const getService = () => (service ??= getDefaultService());
  function handleError(error, res, next) {
    if (error instanceof AccountInputError) return res.status(400).json({ message: error.message });
    if (error instanceof InvalidResetTokenError) return res.status(400).json({ message: error.message });
    if (error instanceof RecoveryUnavailableError) return res.status(503).json({ message: error.message });
    next(error);
  }
  return {
    async forgot(req, res, next) {
      res.set("Cache-Control", "no-store");
      try {
        const email = normalizeEmail(req.body?.email);
        const message = await getService().request(email);
        return res.status(202).json({ message });
      } catch (error) { return handleError(error, res, next); }
    },
    async reset(req, res, next) {
      res.set("Cache-Control", "no-store");
      try {
        const message = await getService().reset(req.body?.token, req.body?.password);
        return res.status(200).json({ message });
      } catch (error) { return handleError(error, res, next); }
    },
  };
}
