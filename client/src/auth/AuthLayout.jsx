// The dark page around the login and password forms (design "new 14"). Owner: M1.
import { FullLogo } from '../shared/ui/Brand.jsx';

export function AuthLayout({ children }) {
  return (
    <main className="on-dark flex min-h-screen flex-col items-center justify-center gap-6 bg-sidebar p-4">
      <div className="w-full max-w-sm rounded-xl bg-surface p-6 text-ink [&_:focus-visible]:outline-info">
        <div className="mb-4">
          <FullLogo />
        </div>
        {children}
      </div>
    </main>
  );
}
