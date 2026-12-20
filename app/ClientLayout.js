"use client";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import Link from "next/link";
import Image from "next/image";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useState, useRef } from "react";
import Footer from "@/app/components/Footer";
import ProductTour from "@/app/components/ProductTour";
import { hasGuestSessionData } from "@/lib/guestMigration";

function NavBar() {
  const { user, profile, logout, signInFromGuest, isGuest, totalUserCount } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [showSignInModal, setShowSignInModal] = useState(false);
  const [signInPending, setSignInPending] = useState(false);
  const [signInError, setSignInError] = useState("");
  const dropdownRef = useRef(null);
  const isCurrentSection = (href) => pathname === href || pathname.startsWith(`${href}/`);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = async () => {
    await logout();
    router.replace("/login");
  };

  const handleGuestSignIn = async (transferData) => {
    try {
      setSignInError("");
      setSignInPending(true);
      await signInFromGuest({ transferData });
      setShowSignInModal(false);
      router.replace("/");
    } catch (error) {
      console.error("Guest sign-in error:", error);
      setSignInError(
        error?.code === "auth/popup-closed-by-user"
          ? "Sign-in cancelled. You are still in Guest View."
          : "Google sign-in failed. Please try again."
      );
    } finally {
      setSignInPending(false);
    }
  };

  const hasGuestData = isGuest && showSignInModal ? hasGuestSessionData() : false;

  return (
    <>
    <header className="w-full bg-slate-900 border-b border-slate-800 sticky top-0 z-50 px-6 py-4 flex justify-between items-center shadow-md">
      <Link href="/" className="flex items-center gap-3 hover:opacity-90 transition-opacity">
        <Image
          src="/vex-logo.png"
          alt="VEX Logo"
          width={56}
          height={56}
          className="w-13 h-13"
        />
        <div className="text-xl font-black font-mono tracking-wider uppercase">
          VEX <span className="text-transparent bg-clip-text bg-gradient-to-r from-red-500 to-blue-500">Central</span>
        </div>
      </Link>

      <nav className="flex items-center gap-5">
        {typeof totalUserCount === "number" && (
          <div
            title={`${totalUserCount} total ${totalUserCount === 1 ? "account" : "accounts"} registered`}
            className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border border-slate-700/80 bg-slate-950/60 text-[10px] font-mono uppercase tracking-wider text-slate-300"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            <span>{totalUserCount} total {totalUserCount === 1 ? "user" : "users"}</span>
          </div>
        )}

        {isGuest && (
          <div className="px-3 py-1 rounded-full border border-amber-500/40 bg-amber-500/10 text-[10px] font-mono font-bold uppercase tracking-wider text-amber-200">
            Guest View
          </div>
        )}

        <Link
          href="/simulator"
          data-tour="nav-simulator"
          onClick={() => window.dispatchEvent(new CustomEvent("vex-tour:navigate", { detail: { destination: "simulator" } }))}
          aria-current={isCurrentSection("/simulator") ? "page" : undefined}
          className={`rounded-xl px-2.5 py-1.5 text-xs font-mono font-bold uppercase tracking-wider transition-colors ${
            isCurrentSection("/simulator")
              ? "bg-red-500/10 text-red-300 ring-1 ring-red-400/40"
              : "text-slate-400 hover:text-red-400"
          }`}
        >
          Simulator
        </Link>

        <p>|</p>

        <Link
          href="/scouting"
          data-tour="nav-scouting"
          onClick={() => window.dispatchEvent(new CustomEvent("vex-tour:navigate", { detail: { destination: "scouting" } }))}
          aria-current={isCurrentSection("/scouting") ? "page" : undefined}
          className={`rounded-xl px-2.5 py-1.5 text-xs font-mono font-bold uppercase tracking-wider transition-colors ${
            isCurrentSection("/scouting")
              ? "bg-blue-500/10 text-blue-300 ring-1 ring-blue-400/40"
              : "text-slate-400 hover:text-blue-400"
          }`}
        >
          Scouting
        </Link>

        <p>|</p>

        <Link
        href="/team"
        data-tour="nav-team"
        onClick={() => window.dispatchEvent(new CustomEvent("vex-tour:navigate", { detail: { destination: "team" } }))}
        aria-current={isCurrentSection("/team") ? "page" : undefined}
        className={`rounded-xl px-2.5 py-1.5 text-xs font-mono font-bold uppercase tracking-wider transition-colors ${
          isCurrentSection("/team")
            ? "bg-cyan-500/10 text-cyan-300 ring-1 ring-cyan-400/40"
            : "text-slate-400 hover:text-cyan-400"
        }`}
        >
          Team Workspace
        </Link>
        
        {user && (
          <div className="relative flex items-center border-l border-slate-800 pl-5 ml-2" ref={dropdownRef}>
            <button
              onClick={() => setDropdownOpen(!dropdownOpen)}
              className="flex items-center gap-3 hover:opacity-80 transition-opacity"
            >
              {/* User avatar */}
              {user.photoURL ? (
                <div
                  aria-label={user.displayName || "User"}
                  className="w-8 h-8 rounded-full border-2 border-slate-700 bg-cover bg-center"
                  style={{ backgroundImage: `url(${user.photoURL})` }}
                />
              ) : (
                <div className="w-8 h-8 rounded-full border-2 border-slate-700 bg-slate-800 flex items-center justify-center text-sm font-bold text-slate-200">
                  {user.displayName?.[0] ?? "U"}
                </div>
              )}

              {/* Display name */}
              <span className="text-xs font-mono text-slate-300 hidden md:block">
                {profile?.preferredName || profile?.name || user.displayName?.split(" ")[0] || "User"}
              </span>

              <span className="text-[10px] text-slate-500 ml-1">▼</span>
            </button>

            {/* Dropdown Menu */}
            {dropdownOpen && (
              <div className="absolute right-0 top-full mt-3 w-52 bg-slate-900 border border-slate-700 rounded-lg shadow-2xl overflow-hidden py-1 z-50">
                {isGuest ? (
                  <>
                    <button
                      onClick={() => {
                        setDropdownOpen(false);
                        setSignInError("");
                        setShowSignInModal(true);
                      }}
                      className="w-full text-left px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider text-blue-400 hover:bg-slate-800 hover:text-blue-300 transition-colors"
                    >
                      Sign In with Google
                    </button>
                    <button
                      onClick={() => {
                        setDropdownOpen(false);
                        handleLogout();
                      }}
                      className="w-full text-left px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider text-red-400 hover:bg-slate-800 hover:text-red-300 transition-colors"
                    >
                      Sign Out
                    </button>
                  </>
                ) : (
                  <>
                    <Link
                      href="/settings"
                      onClick={() => setDropdownOpen(false)}
                      className="block px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
                    >
                      Settings
                    </Link>
                    <button
                      onClick={() => {
                        setDropdownOpen(false);
                        handleLogout();
                      }}
                      className="w-full text-left px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider text-red-400 hover:bg-slate-800 hover:text-red-300 transition-colors"
                    >
                      Sign Out
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </nav>
    </header>

    {showSignInModal && (
      <div
        className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="guest-signin-title"
      >
        <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
          <h2 id="guest-signin-title" className="text-lg font-black font-mono text-white">
            Sign in with Google
          </h2>
          <p className="mt-2 text-sm text-slate-300 leading-relaxed">
            {hasGuestData
              ? "Would you like to transfer your guest data (saved scripts, competitions, scouting teams, and workspaces) to a new Google account? Data can only be transferred when creating a brand-new account."
              : "Sign in with Google to save and share your workspaces, competitions, and simulator scripts."}
          </p>

          {signInError && (
            <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-mono text-red-300">
              {signInError}
            </div>
          )}

          <div className="mt-6 flex flex-col gap-2.5">
            {hasGuestData ? (
              <>
                <button
                  type="button"
                  disabled={signInPending}
                  onClick={() => handleGuestSignIn(true)}
                  className="w-full rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 px-4 py-2.5 text-xs font-mono font-bold uppercase tracking-wider text-white transition-colors"
                >
                  {signInPending ? "Signing in..." : "Transfer Data & Sign In"}
                </button>
                <button
                  type="button"
                  disabled={signInPending}
                  onClick={() => handleGuestSignIn(false)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 px-4 py-2.5 text-xs font-mono font-bold uppercase tracking-wider text-slate-200 transition-colors"
                >
                  Sign In Without Transferring
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={signInPending}
                onClick={() => handleGuestSignIn(false)}
                className="w-full rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 px-4 py-2.5 text-xs font-mono font-bold uppercase tracking-wider text-white transition-colors"
              >
                {signInPending ? "Signing in..." : "Continue with Google"}
              </button>
            )}
            <button
              type="button"
              disabled={signInPending}
              onClick={() => setShowSignInModal(false)}
              className="w-full rounded-lg px-4 py-2 text-xs font-mono text-slate-400 hover:text-white transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
}

function AuthGuard({ children }) {
  const { user, profile, isAuthLoading, isGuest, transferNotice, clearTransferNotice } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const isPublicRoute = pathname === "/login";
    const isOnboardingRoute = pathname === "/onboarding";

    if (isAuthLoading) {
      return;
    }

    if (user === null && !isPublicRoute) {
      router.replace("/login");
      return;
    }

    if (user && !profile && !isOnboardingRoute) {
      router.replace("/onboarding");
      return;
    }

    if (user && profile && isOnboardingRoute) {
      router.replace("/");
    }
  }, [user, profile, isAuthLoading, pathname, router]);

  if (isAuthLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-4 border-slate-700 border-t-red-500 rounded-full animate-spin" />
          <p className="text-slate-600 font-mono text-xs uppercase tracking-widest">Loading VEX Central...</p>
        </div>
      </div>
    );
  }

  if (pathname === "/login") {
    return <>{children}</>;
  }

  if (!user) {
    return null;
  }

  if (pathname === "/onboarding") {
    return <>{children}</>;
  }

  if (!profile) {
    return null;
  }

  if (user && profile) {
    return (
      <>
        <NavBar />
        {isGuest && (
          <div className="w-full">
            <div className="max-w-6xl mx-auto px-6 pt-5">
              <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
                Guest preview: workspaces are temporary and will be deleted when you leave guest mode. Sign in to keep and share a workspace.
              </p>
            </div>
          </div>
        )}
        {transferNotice && (
          <div className="w-full">
            <div className="max-w-6xl mx-auto px-6 pt-5">
              <div
                role="alert"
                className="flex items-center justify-between gap-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200"
              >
                <span>{transferNotice.message}</span>
                <button
                  type="button"
                  onClick={clearTransferNotice}
                  aria-label="Dismiss notice"
                  className="shrink-0 rounded px-2 py-0.5 text-xs font-mono uppercase tracking-wider text-amber-300 hover:bg-amber-500/20"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        )}
        <div className="flex-1">{children}</div>
        <ProductTour />
        <Footer />
      </>
    );
  }

  return null;
}

export default function ClientLayout({ children }) {
  return (
    <AuthProvider>
      <AuthGuard>{children}</AuthGuard>
    </AuthProvider>
  );
}
