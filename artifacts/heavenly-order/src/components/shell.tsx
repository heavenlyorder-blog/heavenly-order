import type { CSSProperties, ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { AccountMenu } from "@/components/AccountMenu";
import { SearchTriggerButton } from "@/components/SearchOverlay";
import { useAuth } from "@/lib/auth";
import { HO_THEME } from "@/lib/pairs";

export function Shell({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const [location] = useLocation();
  const auth = useAuth();

  return (
    <div
      style={HO_THEME.light as unknown as CSSProperties}
      className="min-h-[100dvh] bg-[#F6F2EA] text-[#23201B] flex flex-col"
    >
      <header className="mx-auto flex w-full max-w-2xl items-center justify-between px-5 pt-5">
        <Link href="/" data-testid="link-home" className="inline-flex min-h-[44px] items-center gap-2.5 text-[#23201B]">
          <img
            src="/logo-rosette.png"
            alt=""
            aria-hidden="true"
            className="h-6 w-6 object-contain"
          />
          <span className="font-serif text-[19px] tracking-tight">Heavenly Order</span>
        </Link>
        <div className="flex items-center">
          <SearchTriggerButton />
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
      <footer className="border-t border-[#E4DCCB]">
        <div className="mx-auto flex max-w-2xl flex-col gap-3 px-5 py-8 text-[13px] leading-relaxed text-[#5E574B] sm:flex-row sm:items-center sm:justify-between">
          <div>
            {footer ?? <p>Heavenly Order is a reading companion for the literary structure of the Quran.</p>}
          </div>
          <nav aria-label="Legal" className="flex shrink-0 items-center gap-1">
            <Link
              href="/privacy"
              data-testid="link-privacy"
              aria-current={location === "/privacy" ? "page" : undefined}
              className={`inline-flex min-h-[44px] items-center rounded-md px-2 -ml-2 underline-offset-4 transition-colors hover:text-[#23201B] hover:underline sm:ml-0 ${
                location === "/privacy" ? "font-medium text-[#23201B]" : "text-[#5E574B]"
              }`}
            >
              Privacy Policy
            </Link>
            <span aria-hidden="true" className="text-[#CFC3AA]">
              ·
            </span>
            <Link
              href="/terms"
              data-testid="link-terms"
              aria-current={location === "/terms" ? "page" : undefined}
              className={`inline-flex min-h-[44px] items-center rounded-md px-2 underline-offset-4 transition-colors hover:text-[#23201B] hover:underline ${
                location === "/terms" ? "font-medium text-[#23201B]" : "text-[#5E574B]"
              }`}
            >
              Terms of Service
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
