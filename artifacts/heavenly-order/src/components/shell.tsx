import type { CSSProperties, ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { AccountMenu } from "@/components/AccountMenu";
import { SearchTriggerButton } from "@/components/SearchOverlay";
import { SurahPicker } from "@/components/SurahPicker";
import { useAuth } from "@/lib/auth";
import { HO_THEME } from "@/lib/pairs";

interface ShellProps {
  children: ReactNode;
  footer?: ReactNode;
  dark?: boolean;
  headerActions?: ReactNode;
}

export function Shell({
  children,
  footer,
  dark = false,
  headerActions,
}: ShellProps) {
  const [location] = useLocation();
  const auth = useAuth();
  const themeStyle = {
    ...(dark ? HO_THEME.dark : HO_THEME.light),
    background: "var(--ho-bg)",
    color: "var(--ho-ink)",
  } as unknown as CSSProperties;

  return (
    <div
      style={themeStyle}
      className="min-h-[100dvh] flex flex-col"
    >
      <header className="mx-auto flex w-full max-w-2xl flex-nowrap items-center gap-1 px-3 pt-5 max-[360px]:px-2 sm:gap-2 sm:px-5">
        <Link
          href="/"
          data-testid="link-home"
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 sm:gap-2.5"
          style={{ color: "var(--ho-ink)" }}
        >
          <img
            src="/logo-rosette.png"
            alt=""
            aria-hidden="true"
            className="h-5 w-5 object-contain max-[360px]:h-[18px] max-[360px]:w-[18px] sm:h-6 sm:w-6"
          />
          <span className="whitespace-nowrap font-serif text-[16px] tracking-tight max-[360px]:text-[15px] sm:text-[19px]">Heavenly Order</span>
        </Link>
        <SurahPicker className="mx-1 min-w-0 flex-1 sm:mx-2" />
        <div className="flex shrink-0 items-center">
          <SearchTriggerButton />
          {headerActions}
          <AccountMenu
            authenticated={auth.authenticated}
            user={auth.user}
            onSignIn={() => auth.signIn()}
            onSignOut={auth.signOut}
            onDeleteData={auth.deleteMyData}
          />
        </div>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pb-16">{children}</main>
      <footer style={{ borderTop: "1px solid var(--ho-line)" }}>
        <div
          className="mx-auto flex max-w-2xl flex-col gap-3 px-5 py-8 text-[13px] leading-relaxed sm:flex-row sm:items-center sm:justify-between"
          style={{ color: "var(--ho-muted)" }}
        >
          <div>
            {footer ?? <p>Heavenly Order is a reading companion for the literary structure of the Quran.</p>}
          </div>
          <nav aria-label="Legal" className="flex shrink-0 items-center gap-1">
            <Link
              href="/privacy"
              data-testid="link-privacy"
              aria-current={location === "/privacy" ? "page" : undefined}
              className="inline-flex min-h-[44px] items-center rounded-md px-2 -ml-2 underline-offset-4 transition-colors hover:underline sm:ml-0"
              style={{
                color:
                  location === "/privacy"
                    ? "var(--ho-ink)"
                    : "var(--ho-muted)",
              }}
            >
              Privacy Policy
            </Link>
            <span
              aria-hidden="true"
              style={{ color: "var(--ho-line2)" }}
            >
              ·
            </span>
            <Link
              href="/terms"
              data-testid="link-terms"
              aria-current={location === "/terms" ? "page" : undefined}
              className="inline-flex min-h-[44px] items-center rounded-md px-2 underline-offset-4 transition-colors hover:underline"
              style={{
                color:
                  location === "/terms"
                    ? "var(--ho-ink)"
                    : "var(--ho-muted)",
              }}
            >
              Terms of Service
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
