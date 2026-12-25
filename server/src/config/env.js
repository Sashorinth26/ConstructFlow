// Checks every setting once, at the start. Owner: M4 (D68).
// An error names the setting and says what is expected. It never repeats the value,
// because a value can hold a password.

const NODE_ENVS = ['development', 'test', 'production'];

const SETTINGS = {
  NODE_ENV: {
    expected: 'must be development, test or production',
    isValid: (value) => NODE_ENVS.includes(value),
  },
  PORT: {
    expected: 'must be a whole number from 1 to 65535',
    isValid: (value) => /^[0-9]+$/.test(value) && Number(value) >= 1 && Number(value) <= 65535,
  },
  APP_ORIGIN: {
    expected: 'must be the address of the website, such as http://localhost:3000, with nothing after it',
    isValid: (value) => /^https?:\/\/[^/\s?#]+$/.test(value),
  },
  MONGODB_URI: {
    expected: 'must be a mongodb:// or mongodb+srv:// address that ends with a database name',
    // The database name is required: without it MongoDB silently uses "test".
    isValid: (value) => /^mongodb(\+srv)?:\/\/[^/\s]+\/[^/?\s]+(\?\S*)?$/.test(value),
  },
};

export class SettingsError extends Error {
  constructor(problems) {
    super(`Wrong settings. ${problems.join('. ')}.`);
    this.name = 'SettingsError';
  }
}

export function readEnv(source = process.env) {
  const problems = [];
  for (const [name, { expected, isValid }] of Object.entries(SETTINGS)) {
    if (!source[name]) problems.push(`${name} is missing`);
    else if (!isValid(source[name])) problems.push(`${name} ${expected}`);
  }
  if (problems.length > 0) throw new SettingsError(problems);

  return Object.freeze({
    nodeEnv: source.NODE_ENV,
    port: Number(source.PORT),
    mongodbUri: source.MONGODB_URI,
    appOrigin: source.APP_ORIGIN,
    // Only this computer can reach a development or test server. In production the
    // server runs in a container and has to accept connections from outside it (D50).
    host: source.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1',
  });
}
