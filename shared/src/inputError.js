// A value a person entered cannot be accepted. The server answers it with 422,
// and a screen can show the message next to the field. Plain JavaScript, so it
// works in Node.js and in the browser.
export class InputError extends Error {
  // field: the name of the input field, when the caller knows it.
  constructor(message, field) {
    super(message);
    this.name = 'InputError';
    this.field = field;
  }
}
