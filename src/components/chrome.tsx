import type { ReactNode } from "react";

export function Intro({ kicker, title, lede }: { kicker: string; title: string; lede: string }) {
  return (
    <header className="intro">
      <div className="eyebrow">{kicker}</div>
      <h1>{title}</h1>
      <p>{lede}</p>
    </header>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return <p className="note">{children}</p>;
}

export function ErrorLine({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p className="error" role="alert">
      {children}
    </p>
  );
}
