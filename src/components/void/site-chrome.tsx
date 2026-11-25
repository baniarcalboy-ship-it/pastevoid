import { Link } from "@tanstack/react-router";

export function Logo() {
  return (
    <Link to="/" className="group flex items-center gap-2.5">
      <span className="relative grid size-7 place-items-center rounded-lg bg-primary text-primary-foreground glow">
        <span className="size-2.5 rounded-full bg-background" />
      </span>
      <span className="text-[15px] font-semibold tracking-tight">
        Paste<span className="font-display text-[19px] font-normal italic text-primary">Void</span>
      </span>
    </Link>
  );
}

export function SiteHeader() {
  const link =
    "rounded-full px-3.5 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground";
  const active = { className: `${link} bg-accent text-foreground` };
  return (
    <header className="sticky top-0 z-50 px-4 pt-4">
      <nav className="glass-strong mx-auto flex max-w-6xl items-center justify-between rounded-full py-2 pl-4 pr-2">
        <Logo />
        <div className="flex items-center gap-1">
          <Link to="/" className={link} activeProps={active} activeOptions={{ exact: true }}>
            New
          </Link>
          <Link to="/library" className={link} activeProps={active}>
            Library
          </Link>
          <Link to="/docs" className={link} activeProps={active}>
            API
          </Link>
          <a href="/api/health" className={`${link} hidden items-center gap-2 sm:flex`}>
            <span className="size-1.5 animate-pulse-dot rounded-full bg-primary" />
            Status
          </a>
        </div>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mx-auto mt-32 max-w-6xl px-6 pb-10">
      <div className="flex flex-col gap-6 border-t pt-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-display text-4xl italic leading-none text-foreground sm:text-5xl">
            Into the void.
          </p>
          <p className="mt-3 max-w-sm text-sm text-muted-foreground">
            Versioned pastes, stable aliases and images for humans, bots and game servers. No
            accounts. No expiry.
          </p>
        </div>
        <div className="flex gap-6 font-mono text-xs text-subtle">
          <Link to="/library" className="hover:text-foreground">
            /library
          </Link>
          <Link to="/docs" className="hover:text-foreground">
            /docs
          </Link>
          <a href="/api/health" className="hover:text-foreground">
            /api/health
          </a>
          <span>© {new Date().getFullYear()}</span>
        </div>
      </div>
    </footer>
  );
}

export function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="grain relative min-h-dvh overflow-x-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[720px] void-grid" />
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[720px] -translate-x-1/2 void-orb" />
      <SiteHeader />
      <main className="relative">{children}</main>
      <SiteFooter />
    </div>
  );
}
