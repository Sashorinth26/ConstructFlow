// The one place that turns an error into an answer. Owner: M3.
import { InputError } from '@constructflow/shared/src/inputError.js';

import { AppError, MalformedRequestError, PayloadTooLargeError, ValidationError } from './errors.js';

const UNEXPECTED_MESSAGE = 'Something went wrong. Give the request ID to your administrator.';

// Errors that come from elsewhere: shared helpers, and Express while reading a request.
function fromOutside(error) {
  // A quantity or amount that was refused.
  if (error instanceof InputError) {
    const fieldErrors = error.field ? [{ field: error.field, message: error.message }] : [];
    return new ValidationError(error.message, fieldErrors);
  }
  // Body reader errors have a "type", for example "entity.parse.failed".
  const readingFailed = typeof error?.type === 'string' && error.status >= 400 && error.status < 500;
  // A broken %-code in the address.
  const badAddress = error instanceof URIError && error.status === 400;
  if (readingFailed && error.status === 413) return new PayloadTooLargeError();
  if (readingFailed || badAddress) return new MalformedRequestError();
  return null;
}

// What may go into the log about an unexpected error: its kind and the places in the code.
// Never its message, which can contain request data or the database address.
function safeDetails(error) {
  if (!(error instanceof Error)) return { name: typeof error };
  const afterMessage = String(error.stack).split(error.message || '\n').pop();
  return {
    name: error.name,
    code: error.code,
    at: afterMessage.split('\n').filter((line) => /^\s+at /.test(line)).map((line) => line.trim()),
  };
}

export function createErrorHandler({ logger }) {
  // Express knows an error handler by its four inputs, also when the last one is not used.
  return function errorHandler(error, req, res, next) {
    void next;
    const known = error instanceof AppError ? error : fromOutside(error);
    if (!known) {
      logger.error({ requestId: req.id, method: req.method, ...safeDetails(error) });
    }
    // Part of an answer is already sent. Cut the connection; do not call next(), because
    // Express would then print the whole error.
    if (res.headersSent) {
      req.socket.destroy();
      return;
    }
    res.status(known ? known.status : 500).json({
      error: {
        code: known ? known.code : 'UNEXPECTED',
        message: known ? known.message : UNEXPECTED_MESSAGE,
        fieldErrors: known ? known.fieldErrors : [],
        requestId: req.id,
      },
    });
  };
}
