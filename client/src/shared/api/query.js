// "?a=1&b=2" from the filled values of the filters. Owner: M3.
export function query(values) {
  const filled = Object.entries(values).filter(([, value]) => value !== '' && value !== undefined);
  return filled.length ? `?${new URLSearchParams(filled)}` : '';
}
