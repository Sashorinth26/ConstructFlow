// A problem that stops the start, with a message that is safe to show. Owner: M3.
export class StartError extends Error {
  constructor(message) {
    super(message);
    this.name = 'StartError';
  }
}
