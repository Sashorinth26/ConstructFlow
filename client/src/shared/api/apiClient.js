// The only place that talks to the server. Owner: M3.
// The session is a cookie that scripts cannot read; the browser sends it by itself.
// The CSRF token is kept in memory only: never in localStorage or sessionStorage.

const BASE = '/api/v1';
const TIME_LIMIT_MS = 30_000;

export const NO_CONNECTION = 'NO_CONNECTION';
const NO_CONNECTION_MESSAGE =
  'The server cannot be reached. Check your connection, wait a moment and try again.';

export class ApiError extends Error {
  constructor({ status = 0, code, message, fieldErrors = [], requestId }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
    this.requestId = requestId;
  }
}

let csrfToken = null;
let onSessionEnded = () => {};

export const setSessionEndedHandler = (handler) => {
  onSessionEnded = handler;
};
export const forgetCsrfToken = () => {
  csrfToken = null;
};

const unreachable = (status) =>
  new ApiError({ status, code: NO_CONNECTION, message: NO_CONNECTION_MESSAGE });

// Gives back the "data" of the answer, or throws ApiError.
// headers: extra ones, such as the Idempotency-Key of a posting.
export async function api(method, path, body, headers) {
  return (await request(method, path, body, headers)).data;
}

// A list: { items, total, page, pageSize }.
export async function apiList(path) {
  const { data, meta } = await request('GET', path);
  return { items: data, total: meta.total, page: meta.page, pageSize: meta.pageSize };
}

async function request(method, path, body, extra) {
  const headers = { ...extra };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (method !== 'GET' && csrfToken) headers['x-csrf-token'] = csrfToken;

  let response;
  let json;
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
      signal: AbortSignal.timeout(TIME_LIMIT_MS),
    });
    json = await response.json();
  } catch {
    // No answer, or one that is not ours (the development proxy while the server is down).
    throw unreachable(response?.status);
  }

  if (!response.ok) {
    if (!json?.error?.code) throw unreachable(response.status);
    const error = new ApiError({ ...json.error, status: response.status });
    if (error.code === 'NOT_LOGGED_IN') {
      csrfToken = null;
      onSessionEnded();
    }
    throw error;
  }
  // Login, "who am I" and a password change give the token for the next changes.
  if (json.data?.csrfToken) csrfToken = json.data.csrfToken;
  return json;
}
