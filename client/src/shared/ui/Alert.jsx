// A message box. Its meaning is in the words, never only in the colour. Owner: M3.
const TONES = {
  positive: 'bg-positive-soft text-positive',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
};

export function Alert({ tone = 'info', children }) {
  // "alert" is read out at once by a screen reader, "status" when it is free.
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={`rounded-lg px-4 py-3 ${TONES[tone]}`}>
      {children}
    </div>
  );
}
