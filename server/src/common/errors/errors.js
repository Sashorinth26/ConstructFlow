// The typed errors that services and middleware throw. Owner: M3.
// Each class stands for one HTTP status. The code says exactly what went wrong.
import { ERROR_STATUS } from '@constructflow/shared/src/errorCodes.js';

export class AppError extends Error {
  // code: a name from errorCodes.js. message: tells the user what to do.
  // fieldErrors: [{ field, message }], for wrong input.
  constructor(status, code, message, fieldErrors = []) {
    super(message);
    if (ERROR_STATUS[code] !== status) {
      // A programming mistake, for example a 409 code used in a ForbiddenError.
      throw new Error(`${code} is not an error code with status ${status}`);
    }
    this.name = new.target.name;
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export class MalformedRequestError extends AppError {
  constructor(message = 'The request could not be read. Check its format.') {
    super(400, 'MALFORMED_REQUEST', message);
  }
}

export class NotLoggedInError extends AppError {
  constructor(message = 'Log in to continue.', code = 'NOT_LOGGED_IN') {
    super(401, code, message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You are not allowed to do this.', code = 'NOT_ALLOWED') {
    super(403, code, message);
  }
}

export class NotFoundError extends AppError {
  // Also used for records outside the user's scope, so that nothing is revealed.
  constructor(message = 'Not found.') {
    super(404, 'NOT_FOUND', message);
  }
}

export class ConflictError extends AppError {
  // There is no default code: the caller must say which rule was broken.
  constructor(code, message) {
    super(409, code, message);
  }
}

export class PayloadTooLargeError extends AppError {
  constructor(message = 'The request is too large. Send less at once.') {
    super(413, 'PAYLOAD_TOO_LARGE', message);
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Check the marked fields.', fieldErrors = []) {
    super(422, 'INVALID_INPUT', message, fieldErrors);
  }
}

export class TooManyAttemptsError extends AppError {
  constructor(message = 'Too many attempts. Wait a little and try again.') {
    super(429, 'TOO_MANY_ATTEMPTS', message);
  }
}
