import Link from "next/link";
import { ChevronLeft } from "lucide-react";

export default function PrivacyPage() {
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
        <h1 className="text-2xl font-extrabold">Privacy Policy</h1>
        <div className="space-y-4 text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8]">
          <p>
            Bookmark Vault is a personal digital library. Your account metadata (titles, URLs, folders, tags, notes, and upload status) is stored in Supabase PostgreSQL protected by Row Level Security so only your authenticated account can read or modify your records.
          </p>
          <p>
            Images and documents you upload are saved directly to your personal Google Drive under the <code className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">Bookmark Vault</code> folder using the minimal <code className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">drive.file</code> scope. Uploaded files remain private by default and are never made publicly accessible to generate thumbnails.
          </p>
          <p>
            OAuth refresh tokens are encrypted server-side and are never sent to browser storage. You can disconnect Google Drive inside Settings or revoke app access at any time from your Google Account permissions page.
          </p>
        </div>
      </div>
    </div>
  );
}
