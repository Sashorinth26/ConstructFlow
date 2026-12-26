// A browser describes itself with a long text. This makes it readable. Owner: M3.
// The order matters: Edge also says "Chrome", and Chrome also says "Safari".
const BROWSERS = [
  [/Edg\//, 'Microsoft Edge'],
  [/Firefox\//, 'Firefox'],
  [/Chrome\//, 'Chrome'],
  [/Safari\//, 'Safari'],
];
const SYSTEMS = [
  [/Android/, 'Android'],
  [/iPhone|iPad/, 'iPhone or iPad'],
  [/Windows/, 'Windows'],
  [/Mac OS X/, 'Mac'],
  [/Linux/, 'Linux'],
];

const find = (list, text) => list.find(([pattern]) => pattern.test(text))?.[1];

// Anything not recognised is shown as it is.
export function deviceName(description) {
  if (!description) return 'Unknown device';
  const browser = find(BROWSERS, description);
  const system = find(SYSTEMS, description);
  return browser && system ? `${browser} on ${system}` : description;
}
