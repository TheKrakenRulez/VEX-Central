"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useAuth } from "@/context/AuthContext";

const FEEDBACK_CATEGORIES = [
  "Bug Report",
  "Feature Request",
  "General Feedback",
  "Other",
];

export default function Footer() {
  const { user, isGuest } = useAuth() || {};
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [category, setCategory] = useState("General Feedback");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  const openFeedback = () => {
    setError("");
    setSubmitted(false);
    setEmail(!isGuest && user?.email ? user.email : "");
    setFeedbackOpen(true);
  };

  const closeFeedback = () => {
    setFeedbackOpen(false);
    setError("");
    setSubmitted(false);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmedMessage = message.trim();
    if (!trimmedMessage) {
      setError("Please type your feedback before submitting.");
      return;
    }

    const payload = {
      category,
      message: trimmedMessage,
      email: email.trim(),
    };

    // Show confirmation immediately and let the request finish in the background
    setError("");
    setSubmitted(true);
    setMessage("");
    setCategory("General Feedback");

    fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch((err) => {
      console.error("Feedback submit error:", err);
    });
  };

  return (
    <>
    <footer className="w-full bg-slate-950 border-t border-slate-800/80 text-slate-400 py-10 px-4 md:px-8 mt-auto">
      <div className="max-w-6xl mx-auto flex flex-col gap-8">
        {/* Top Grid: Info + Quick Nav + Tech Stack */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          {/* Brand & Description (5 cols) */}
          <div className="md:col-span-5 space-y-3">
            <Link href="/" className="inline-flex items-center gap-3 hover:opacity-90 transition-opacity">
              <Image
                src="/vex-logo.png"
                alt="VEX Central Logo"
                width={36}
                height={36}
                className="w-9 h-9"
              />
              <span className="text-lg font-black font-mono tracking-wider uppercase text-white">
                VEX <span className="text-transparent bg-clip-text bg-gradient-to-r from-red-500 to-blue-500">Central</span>
              </span>
            </Link>
            <p className="text-xs text-slate-400 leading-relaxed max-w-sm font-sans">
              The ultimate companion platform for VEX V5 Robotics teams to simulate autonomous routines, scout competition matches, and collaborate in real-time.
            </p>
          </div>

          {/* Quick Navigation (4 cols) */}
          <div className="md:col-span-4 space-y-2">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-200">
              Quick Navigation
            </h3>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              <Link href="/" className="hover:text-emerald-400 transition-colors">
                Home
              </Link>
              <Link href="/simulator" className="hover:text-red-400 transition-colors">
                Simulator
              </Link>
              <Link href="/scouting" className="hover:text-blue-400 transition-colors">
                Scouting
              </Link>
              <Link href="/team" className="hover:text-emerald-400 transition-colors">
                Team Workspace
              </Link>

              <Link href="/settings" className="hover:text-slate-200 transition-colors">
                Settings
              </Link>
            </div>
          </div>

          {/* GitHub & Tech Stack (3 cols) */}
          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-200">
              Project & Codebase
            </h3>
            
            {/* GitHub Direct Link for College Reviewers */}
            <a
              href="https://github.com/TheKrakenRulez/VEX-Central"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs font-mono text-slate-200 hover:border-slate-600 hover:bg-slate-800 transition-all group shadow-sm"
              title="Direct repository link for college reviewers"
            >
              <svg className="w-4 h-4 fill-current text-slate-300 group-hover:text-white" viewBox="0 0 24 24">
                <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
              </svg>
              <span>GitHub Repository</span>
              <span className="text-[10px] text-emerald-400 font-bold ml-auto">↗</span>
            </a>

            <button
              type="button"
              onClick={openFeedback}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs font-mono text-slate-200 hover:border-blue-500/50 hover:bg-slate-800 transition-all shadow-sm"
            >
              <span>💬</span>
              <span>Send Feedback</span>
            </button>

            {/* Subtle Tech Stack Nod */}
            <p className="text-[11px] font-mono text-slate-500">
              Built with <span className="text-slate-300">Next.js</span>, <span className="text-slate-300">Tailwind CSS</span>, and <span className="text-slate-300">Firebase</span>.
            </p>
          </div>
        </div>

        {/* Bottom Line: Copyright & Info */}
        <div className="pt-6 border-t border-slate-900 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-mono text-slate-500">
          <p>© 2026 VEX Central. All rights reserved.</p>
          <p className="text-[11px]">Designed for VEX V5 Robotics Competition Teams</p>
        </div>
      </div>
    </footer>

    {feedbackOpen && (
      <div
        className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/70 backdrop-blur-md p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-modal-title"
        onClick={closeFeedback}
      >
        <div
          className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <h2 id="feedback-modal-title" className="text-lg font-black font-mono text-white">
                Send Feedback
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Found a bug or have an idea? Let us know.
              </p>
            </div>
            <button
              type="button"
              onClick={closeFeedback}
              aria-label="Close feedback modal"
              className="rounded-lg px-2 py-1 text-sm text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            >
              ✕
            </button>
          </div>

          {submitted ? (
            <div className="py-6 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xl">
                ✓
              </div>
              <p className="text-sm font-mono text-white">
                Thanks for your feedback! It&apos;s greatly appreciated.
              </p>
              <button
                type="button"
                onClick={closeFeedback}
                className="rounded-lg bg-slate-800 hover:bg-slate-700 px-5 py-2 text-xs font-mono font-bold uppercase tracking-wider text-slate-200 transition-colors"
              >
                Close
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-slate-300 mb-1.5">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
                >
                  {FEEDBACK_CATEGORIES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-slate-300 mb-1.5">
                  Feedback
                </label>
                <textarea
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share what happened or what we should improve..."
                  className="w-full resize-none rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-slate-300 mb-1.5">
                  Email <span className="text-slate-500 normal-case">(optional)</span>
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>

              {error && (
                <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-mono text-red-300">
                  {error}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={closeFeedback}
                  className="rounded-lg px-4 py-2 text-xs font-mono text-slate-400 hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!message.trim()}
                  className="rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 px-5 py-2 text-xs font-mono font-bold uppercase tracking-wider text-white transition-colors"
                >
                  Submit
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    )}
    </>
  );
}
