// F3: a missing or wrong setting is named, and its value is never shown.
import { describe, expect, it } from 'vitest';

import { readEnv, SettingsError } from '../../src/config/env.js';

const good = {
  NODE_ENV: 'development',
  PORT: '3000',
  APP_ORIGIN: 'http://localhost:3000',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/constructflow_test?replicaSet=rs0',
};

function messageFor(source) {
  try {
    readEnv(source);
  } catch (error) {
    expect(error).toBeInstanceOf(SettingsError);
    return error.message;
  }
  throw new Error('the settings were accepted');
}

describe('readEnv', () => {
  it('accepts good settings', () => {
    expect(readEnv(good)).toEqual({
      nodeEnv: 'development',
      port: 3000,
      mongodbUri: good.MONGODB_URI,
      host: '127.0.0.1',
      appOrigin: good.APP_ORIGIN,
    });
  });

  it.each([
    ['development', '127.0.0.1'],
    ['test', '127.0.0.1'],
    ['production', '0.0.0.0'],
  ])('in %s listens on %s', (NODE_ENV, host) => {
    expect(readEnv({ ...good, NODE_ENV }).host).toBe(host);
  });

  it('accepts an Atlas address', () => {
    const uri = 'mongodb+srv://user:p%40ss@cluster.example.test/constructflow?retryWrites=true';
    expect(readEnv({ ...good, MONGODB_URI: uri }).mongodbUri).toBe(uri);
  });

  it.each(['NODE_ENV', 'PORT', 'APP_ORIGIN', 'MONGODB_URI'])('names %s when it is missing or empty', (name) => {
    expect(messageFor({ ...good, [name]: undefined })).toContain(`${name} is missing`);
    expect(messageFor({ ...good, [name]: '' })).toContain(`${name} is missing`);
  });

  it.each([
    ['NODE_ENV', 'hunter2'],
    ['PORT', 'hunter2'],
    ['PORT', '0'],
    ['PORT', '70000'],
    ['PORT', '30.5'],
    ['APP_ORIGIN', 'ftp://hunter2.example.test'],
    ['APP_ORIGIN', 'https://hunter2.example.test/path'],
    ['MONGODB_URI', 'http://admin:hunter2@db.example.test/live'],
    ['MONGODB_URI', 'mongodb://admin:hunter2@db.example.test'],
    ['MONGODB_URI', 'mongodb://admin:hunter2@db.example.test/?replicaSet=rs0'],
    ['MONGODB_URI', 'mongodb://admin:hunter2@db.example.test/live db'],
  ])('refuses %s = %s without showing it', (name, value) => {
    const message = messageFor({ ...good, [name]: value });
    expect(message).toContain(name);
    expect(message).not.toContain('hunter2');
    expect(message).not.toContain('example.test');
  });

  it('names all problems at once', () => {
    const message = messageFor({});
    for (const name of Object.keys(good)) expect(message).toContain(name);
  });
});
