// The logo, as provided by the project owner (docs/assets/logo/). Owner: M3.
// Only cropped and resized. Each file is larger than it is shown, so it stays sharp on
// high-resolution screens.
import fullLogo from '../../assets/logo-full.webp';
import symbol from '../../assets/logo-symbol.png';

// The whole logo with its words, for a white background.
export function FullLogo() {
  return (
    <img src={fullLogo} alt="ConstructFlow" width="480" height="315" className="mx-auto h-auto w-60" />
  );
}

// The crane and building on a white tile: its dark blue cannot be seen on the dark
// sidebar. alt="": the name is written next to it, so a screen reader hears it once.
export function LogoTile({ className }) {
  return (
    <span className="shrink-0 rounded-lg border border-line bg-surface p-1">
      <img src={symbol} alt="" width="192" height="149" className={`h-auto ${className}`} />
    </span>
  );
}
