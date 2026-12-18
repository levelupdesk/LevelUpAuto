import Link from "next/link";

const LINKS = [
  { href: "/workbench", label: "Workbench" },
  { href: "/services", label: "Services" },
  { href: "/dvi", label: "Photo DVI" },
  { href: "/billing", label: "Billing" },
];

export function SiteHeader() {
  return (
    <header className="flex items-center gap-4 border-b border-line px-4 py-3">
      <Link href="/" className="flex items-center gap-3">
        <HelmMark />
        <span>
          <span className="block text-[10px] tracking-[0.18em] text-muted uppercase">Level Up</span>
          <span className="block text-lg leading-none font-semibold tracking-wide">CanHelm</span>
        </span>
      </Link>
      <nav className="ml-auto flex flex-wrap items-center gap-2 text-sm">
        {LINKS.map((link) => (
          <Link key={link.href} href={link.href} className="rounded-md px-2 py-1 text-muted hover:text-paper">
            {link.label}
          </Link>
        ))}
        <span className="rounded-full border border-teal/40 bg-teal/10 px-3 py-1 text-xs font-semibold tracking-wide text-teal uppercase">
          Read-only default
        </span>
      </nav>
    </header>
  );
}

export function HelmMark() {
  return (
    <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
      <circle cx="18" cy="18" r="16" fill="#151c22" stroke="#e6a23c" strokeWidth="1.5" />
      <circle cx="18" cy="18" r="3" fill="#e6a23c" />
      <path d="M18 5v6M18 25v6M5 18h6M25 18h6M8.5 8.5l4 4M23.5 23.5l4 4M27.5 8.5l-4 4M12.5 23.5l-4 4" stroke="#e6a23c" strokeWidth="1.4" />
    </svg>
  );
}
