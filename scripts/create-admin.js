// Creates the first administrator, once (D60). Owner: M1.
//   npm run create-admin
// The password is asked and not shown. It is never a command argument, because commands
// are kept in the terminal history.
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';

import mongoose from 'mongoose';

import { EMAIL_MESSAGE, isEmail } from '../shared/src/email.js';

import { readEnv, SettingsError } from '../server/src/config/env.js';
import { createContainer } from '../server/src/container.js';
import { AppError } from '../server/src/common/errors/errors.js';
import { StartError } from '../server/src/common/errors/StartError.js';

// Asks questions. While a secret is typed, nothing is written back to the screen.
export function createPrompter(input, output) {
  let hidden = false;
  const screen = new Writable({
    write(chunk, encoding, done) {
      if (!hidden) output.write(chunk, encoding);
      done();
    },
  });
  const reader = createInterface({ input, output: screen, terminal: Boolean(input.isTTY) });
  const lines = reader[Symbol.asyncIterator]();

  async function ask(question, { secret = false } = {}) {
    // The question must be readline's own prompt. readline draws the whole line again
    // after Backspace or an arrow key, and with another prompt ("> ") it would wipe
    // the question out.
    reader.setPrompt(question);
    reader.prompt();
    hidden = secret;
    const { value, done } = await lines.next();
    hidden = false;
    if (secret) output.write('\n');
    if (done) throw new Error('No input.');
    return secret ? value : value.trim();
  }
  return { ask, close: () => reader.close() };
}

export async function run({ args, input, output, env }) {
  const say = (text) => output.write(`${text}\n`);
  if (args.length > 0) {
    say('Give no arguments. The command asks for everything, and the password stays hidden.');
    return 1;
  }
  let prompter;
  try {
    const settings = readEnv(env);
    await mongoose.connect(settings.mongodbUri, { serverSelectionTimeoutMS: 5000 });
    const services = createContainer(mongoose.connection);
    await services.prepare();

    prompter = createPrompter(input, output);
    const name = await prompter.ask('Full name: ');
    const email = await prompter.ask('Email: ');
    if (!name) {
      say('A name is needed. Nothing was created.');
      return 1;
    }
    if (!isEmail(email)) {
      say(`Nothing was created. ${EMAIL_MESSAGE}`);
      return 1;
    }
    const password = await prompter.ask('Password (at least 12 characters, not shown): ', { secret: true });
    const again = await prompter.ask('Password again: ', { secret: true });
    if (password !== again) {
      say('The two passwords are not the same. Nothing was created.');
      return 1;
    }
    await services.userActions.createFirstAdministrator({ name, email, password });
    say('The first administrator was created.');
    return 0;
  } catch (error) {
    // Only our own messages are safe to show: others can contain the database address.
    const safe = [AppError, SettingsError, StartError].some((type) => error instanceof type);
    say(`Nothing was created. ${safe ? error.message : `Unexpected ${error.name}.`}`);
    return 1;
  } finally {
    prompter?.close();
    await mongoose.disconnect();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = await run({
    args: process.argv.slice(2),
    input: process.stdin,
    output: process.stdout,
    env: process.env,
  });
}
