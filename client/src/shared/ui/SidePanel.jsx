// The panel beside a list, for one record (design/06, rule 15). On a phone it takes the
// whole screen, because the list beside it is hidden. Owner: M3.
import { useEffect, useRef } from 'react';

import { card, secondaryButton } from './styles.js';

export function SidePanel({ title, onClose, children }) {
  const heading = useRef(null);
  // The keyboard moves into the panel when it opens.
  useEffect(() => heading.current?.focus(), []);
  return (
    <section
      aria-labelledby="panel-title"
      className={`${card} self-start`}
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <h2 id="panel-title" ref={heading} tabIndex={-1} className="text-lg font-bold break-words">
          {title}
        </h2>
        <button type="button" className={secondaryButton} onClick={onClose}>
          Close
        </button>
      </div>
      {children}
    </section>
  );
}
