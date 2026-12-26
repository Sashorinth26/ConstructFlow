// Puts the server's field errors next to their inputs. Owner: M3.
// Gives back true when every error found an input, so no general message is needed.
export function showFieldErrors(error, setError, fields) {
  const known = (error.fieldErrors ?? []).filter(({ field }) => fields.includes(field));
  known.forEach(({ field, message }, index) =>
    setError(field, { message }, { shouldFocus: index === 0 }),
  );
  return known.length > 0 && known.length === error.fieldErrors.length;
}
