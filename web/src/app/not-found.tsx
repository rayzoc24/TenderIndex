import Link from "next/link";

export default function NotFound() {
  return (
    <main className="min-h-screen bg-[#0B0F17] text-[#F1F5F9] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-[#111827] border border-[#243044] rounded-lg p-6 space-y-3 text-center">
        <div className="font-mono-num text-xs uppercase tracking-wider text-[#FBBF24]">
          404 · Not Found
        </div>
        <h1 className="text-lg font-semibold">Record or route not found</h1>
        <p className="text-xs text-[#94A3B8]">
          The requested TenderIndex page or project ID does not exist in the
          current dataset.
        </p>
        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex items-center px-4 py-2 rounded-md bg-[#38BDF8] text-[#0B0F17] text-xs font-semibold hover:bg-[#7DD3FC]"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
