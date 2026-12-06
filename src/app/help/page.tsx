import Link from "next/link";
import { ChevronLeft } from "lucide-react";

export default function HelpPage() {
  return (
    <div className="min-h-dvh bg-[#F4F7FC] px-4 py-8 text-[#0F172A] dark:bg-[#0B1120] dark:text-[#F8FAFC]">
      <div className="mx-auto max-w-2xl space-y-6 rounded-2xl border border-[#DCE4F0] bg-white p-6 sm:p-8 dark:border-[#253352] dark:bg-[#131C2E]">
        <Link
          href="/settings"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-bold text-[#1D5FD6]"
        >
          <ChevronLeft className="h-4 w-4" />
          Back
        </Link>
        <h1 className="text-2xl font-extrabold">Help &amp; PWA Guide</h1>
        <div className="space-y-4 text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8]">
          <section>
            <h2 className="text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              Installing Bookmark Vault as a PWA
            </h2>
            <p className="mt-1">
              On Android Chrome, open the browser menu and select Install App. On iOS Safari, tap the Share button and choose Add to Home Screen.
            </p>
          </section>
          <section>
            <h2 className="text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              Using Share to Bookmark
            </h2>
            <p className="mt-1">
              Web Share Target support varies across operating systems and browsers. On supported Android Chrome installations, sharing a URL or file opens Bookmark Vault on the Save Shared Item screen. On browsers where direct file sharing is unavailable, open Bookmark Vault and use the Add (+) button to paste a URL or pick a file directly.
            </p>
          </section>
          <section>
            <h2 className="text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              Google Drive Folder Structure
            </h2>
            <p className="mt-1">
              Uploaded images are placed in <code className="font-semibold">Bookmark Vault/Images</code> and documents in <code className="font-semibold">Bookmark Vault/Files</code> inside your My Drive.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
