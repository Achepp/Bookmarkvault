import Link from "next/link";
import { ChevronLeft } from "lucide-react";

export default function TermsPage() {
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
        <h1 className="text-2xl font-extrabold">Terms of Service</h1>
        <div className="space-y-4 text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8]">
          <p>
            Bookmark Vault is provided as a personal bookmark, image, and document organizer. You retain full ownership of all links, notes, images, and files saved through the application.
          </p>
          <p>
            File storage capacity, upload quotas, and availability for Drive-backed assets are governed by your connected Google Drive account limits. Removing a bookmark from Bookmark Vault does not delete the underlying Drive file unless you explicitly choose permanent Drive deletion.
          </p>
        </div>
      </div>
    </div>
  );
}
