// The dark page around the login and password forms (design "new 14"). Owner: M1.
export function AuthLayout({ children }) {
  return (
    <main className="on-dark flex min-h-screen flex-col items-center justify-center gap-6 bg-sidebar p-4">
      <p className="flex items-center gap-3 text-xl font-bold text-surface">
        <span aria-hidden="true" className="size-10 rounded-lg bg-primary" />
        <span>
          ConstructFlow
          <span className="block text-xs font-normal text-sidebar-text">Material operations</span>
        </span>
      </p>
      <div className="w-full max-w-sm rounded-xl bg-surface p-6 text-ink [&_:focus-visible]:outline-info">
        {children}
      </div>
    </main>
  );
}
