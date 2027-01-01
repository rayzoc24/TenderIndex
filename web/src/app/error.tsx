"use client";

import Link from "next/link";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="min-h-screen bg-[#0B0F17] text-[#F1F5F9] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-[#111827] border border-[#F87171]/40 rounded-lg p-6 space-y-3 text-center">
        <div className="font-mono-num text-xs uppercase tracking-wider text-[#F87171]">
          Runtime Error
        </div>
        <h1 className="text-lg font-semibold">Unable to render TenderIndex</h1>
        <p className="text-xs text-[#94A3B8]">
          {error.message || "An unexpected error occurred while loading data."}
        </p>
        <div className="pt-2 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={reset}
            className="px-4 py-2 rounded-md bg-[#38BDF8] text-[#0B0F17] text-xs font-semibold hover:bg-[#7DD3FC]"
          >
            Retry
          </button>
          <Link
            href="/"
            className="px-4 py-2 rounded-md border border-[#334155] bg-[#161F2E] text-xs font-medium text-[#F1F5F9] hover:border-[#38BDF8]"
          >
            Home
          </Link>
        </div>
      </div>
    </main>
  );
}
