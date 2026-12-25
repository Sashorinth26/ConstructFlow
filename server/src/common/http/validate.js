// Checks the input of a route against Zod schemas before the controller runs. Owner: M3.
import { ValidationError } from '../errors/errors.js';

const PARTS = ['params', 'query', 'body'];

// Use: router.post('/x', validate({ body: z.strictObject({ ... }) }), controller)
// The controller reads req.valid.body, never req.body.
// Write objects with z.strictObject, so that unknown fields are refused.
export function validate(schemas) {
  return function validateInput(req, res, next) {
    const valid = {};
    const fieldErrors = [];
    for (const part of PARTS) {
      if (!schemas[part]) continue;
      const result = schemas[part].safeParse(req[part]);
      if (result.success) {
        valid[part] = result.data;
        continue;
      }
      for (const issue of result.error.issues) {
        fieldErrors.push({ field: issue.path.join('.') || part, message: issue.message });
      }
    }
    if (fieldErrors.length > 0) throw new ValidationError(undefined, fieldErrors);
    req.valid = valid;
    next();
  };
}
