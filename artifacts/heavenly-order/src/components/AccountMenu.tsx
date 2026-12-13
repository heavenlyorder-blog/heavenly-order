import { useState } from "react";
import type { AuthUser } from "@/lib/auth";

interface AccountMenuProps {
  authenticated: boolean;
  user: AuthUser | null;
  isWide?: boolean;
  onSignIn: () => void;
  onSignOut: () => Promise<void>;
  onDeleteData: () => Promise<void>;
  onToast?: (message: string) => void;
  onOpenMenu?: () => void;
}

export function AccountMenu({
  authenticated,
  user,
  isWide = false,
  onSignIn,
  onSignOut,
  onDeleteData,
  onToast,
  onOpenMenu,
}: AccountMenuProps) {
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const close = () => {
    setOpen(false);
    setConfirmDelete(false);
  };

  const handleSignOut = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onSignOut();
      close();
      onToast?.("Signed out of Quran.com");
    } catch {
      onToast?.("Could not sign out right now");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteData = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onDeleteData();
      close();
      onToast?.("Your Heavenly Order account data has been deleted");
    } catch {
      onToast?.("Could not delete data right now");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative inline-flex items-center">
      <button
        type="button"
        aria-label={
          authenticated
            ? `Quran.com account${user?.name ? `: ${user.name}` : ""}`
            : "Sign in with Quran.com"
        }
        aria-expanded={open}
        data-testid="button-account"
        onClick={() => {
          onOpenMenu?.();
          setConfirmDelete(false);
          setOpen((prev) => !prev);
        }}
        className="relative min-w-[44px] h-[44px] max-[360px]:h-10 max-[360px]:min-w-10 px-2 border-0 bg-transparent cursor-pointer flex items-center justify-center gap-1.5"
        style={{ color: "var(--ho-ink)" }}
      >
        <svg
          width="21"
          height="21"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
        </svg>
        {authenticated && (
          <span
            aria-hidden="true"
            className="w-[7px] h-[7px] rounded-full absolute top-[10px] right-[9px]"
            style={{ background: "var(--ho-link)" }}
          />
        )}
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-label="Close"
            onClick={close}
            className="fixed inset-0 z-40 border-0 bg-transparent cursor-default"
          />
          <div
            role="dialog"
            aria-label="Quran.com account"
            data-testid="account-popover"
            className="absolute right-0 top-[calc(100%+6px)] z-50 w-[276px] max-w-[calc(100vw-24px)] rounded-[14px] p-4 flex flex-col gap-3"
            style={{
              background: "var(--ho-card)",
              border: "1px solid var(--ho-line)",
              color: "var(--ho-ink)",
              boxShadow: "0 10px 30px rgba(20, 18, 15, 0.25)",
            }}
          >
            {!authenticated ? (
              <>
                <div>
                  <p
                    className="m-0 font-sans text-[11px] font-semibold uppercase tracking-[0.1em]"
                    style={{ color: "var(--ho-muted)" }}
                  >
                    Quran.com account
                  </p>
                  <p
                    className="m-0 mt-1.5 font-sans text-[13px] leading-[1.45]"
                    style={{ color: "var(--ho-text)" }}
                  >
                    Sign in to save āyah bookmarks directly to your Quran.com
                    account.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onSignIn();
                  }}
                  data-testid="button-sign-in-quran"
                  className="w-full min-h-[44px] rounded-[22px] border-0 cursor-pointer font-sans text-[14px] font-semibold"
                  style={{
                    background: "var(--ho-ink)",
                    color: "var(--ho-card)",
                  }}
                >
                  Sign in with Quran.com
                </button>
              </>
            ) : !confirmDelete ? (
              <>
                <div>
                  <p
                    className="m-0 font-sans text-[11px] font-semibold uppercase tracking-[0.1em]"
                    style={{ color: "var(--ho-muted)" }}
                  >
                    Signed in with Quran.com
                  </p>
                  {user?.name && (
                    <p
                      className="m-0 mt-1 font-serif text-[18px] font-medium leading-[1.25]"
                      data-testid="text-account-name"
                    >
                      {user.name}
                    </p>
                  )}
                  <p
                    className="m-0 mt-1 font-sans text-[12px] leading-[1.4]"
                    style={{ color: "var(--ho-muted)" }}
                  >
                    Your āyah bookmarks sync with Quran.com.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSignOut}
                  data-testid="button-sign-out"
                  className="w-full min-h-[42px] rounded-[21px] bg-transparent cursor-pointer font-sans text-[14px] font-semibold disabled:opacity-50"
                  style={{
                    border: "1px solid var(--ho-line2)",
                    color: "var(--ho-ink)",
                  }}
                >
                  Sign out
                </button>

                <div
                  className="pt-2.5"
                  style={{ borderTop: "1px solid var(--ho-line)" }}
                >
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmDelete(true)}
                    data-testid="button-delete-my-data"
                    className="w-full min-h-[38px] border-0 bg-transparent cursor-pointer font-sans text-[13px] font-medium text-left px-1"
                    style={{ color: "#97462F" }}
                  >
                    Delete my data
                  </button>
                </div>
              </>
            ) : (
              <>
                <div>
                  <p
                    className="m-0 font-sans text-[11px] font-semibold uppercase tracking-[0.1em]"
                    style={{ color: "#97462F" }}
                  >
                    Delete my data
                  </p>
                  <p
                    className="m-0 mt-1.5 font-sans text-[13px] leading-[1.45]"
                    style={{ color: "var(--ho-text)" }}
                  >
                    This revokes your Quran.com sign-in tokens, deletes
                    everything Heavenly Order holds for your account, and signs
                    you out. Your bookmarks on Quran.com itself stay untouched.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmDelete(false)}
                    className="flex-1 min-h-[42px] rounded-[21px] bg-transparent cursor-pointer font-sans text-[13px] font-semibold"
                    style={{
                      border: "1px solid var(--ho-line2)",
                      color: "var(--ho-ink)",
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleDeleteData}
                    data-testid="button-confirm-delete-data"
                    className="flex-1 min-h-[42px] rounded-[21px] border-0 cursor-pointer font-sans text-[13px] font-semibold disabled:opacity-50"
                    style={{ background: "#97462F", color: "#FFFFFF" }}
                  >
                    {busy ? "Deleting…" : "Delete"}
                  </button>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
