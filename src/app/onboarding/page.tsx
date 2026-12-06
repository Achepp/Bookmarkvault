"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Cloud, ShieldCheck } from "lucide-react";
import { GoogleDriveGlyph, VaultLogo } from "@/components/brand/vault-icons";
import { useVault } from "@/lib/data/vault-store";

export default function OnboardingPage() {
  const router = useRouter();
  const { acceptPrivacy, connectDrive, driveConnection } = useVault();
  const [agreed, setAgreed] = useState(true);
  const [saving, setSaving] = useState(false);

  const isConnected = driveConnection?.connection_status === "connected";

  async function handleFinish(shouldConnectDrive: boolean) {
    if (!agreed) return;
    setSaving(true);
    try {
      await acceptPrivacy();
      if (shouldConnectDrive && !isConnected) {
        connectDrive("/");
        return;
      }
      router.replace("/");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#F4F7FC] px-4 py-10 dark:bg-[#0B1120]">
      <div className="w-full max-w-lg rounded-[24px] border border-[#DCE4F0] bg-white p-6 shadow-sm sm:p-8 dark:border-[#253352] dark:bg-[#131C2E]">
        <div className="flex items-center gap-3">
          <VaultLogo size={40} />
          <div>
            <h1 className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Set Up Your Vault
            </h1>
            <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
              Confirm privacy preferences and connect your personal Google Drive.
            </p>
          </div>
        </div>

        <div className="mt-6 space-y-3 rounded-2xl bg-[#F4F7FC] p-4 text-sm dark:bg-[#0B1120]">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#15803D]" />
            <div>
              <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Your files remain private by default
              </p>
              <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                Bookmark Vault requests the minimal `drive.file` permission to create a `Bookmark Vault` folder and manage only the files you upload through this app.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <GoogleDriveGlyph size={20} />
            <div>
              <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Links stay in your metadata database
              </p>
              <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                Website URLs are saved directly in Supabase without consuming Google Drive space.
              </p>
            </div>
          </div>
        </div>

        <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-[#DCE4F0] p-3.5 dark:border-[#253352]">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[#1D5FD6]"
          />
          <span className="text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC]">
            I agree to the{" "}
            <Link href="/privacy" className="font-bold text-[#1D5FD6] hover:underline">
              Privacy Policy
            </Link>{" "}
            and{" "}
            <Link href="/terms" className="font-bold text-[#1D5FD6] hover:underline">
              Terms of Service
            </Link>
            .
          </span>
        </label>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            disabled={!agreed || saving}
            onClick={() => void handleFinish(true)}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#5B4AD1] px-4 text-sm font-bold text-white transition hover:bg-[#4E3DC2] disabled:opacity-50"
          >
            {isConnected ? (
              <>
                <CheckCircle2 className="h-4 w-4" />
                Continue to Dashboard
              </>
            ) : (
              <>
                <Cloud className="h-4 w-4" />
                Connect Google Drive
              </>
            )}
          </button>

          <button
            type="button"
            disabled={!agreed || saving}
            onClick={() => void handleFinish(false)}
            className="min-h-[48px] rounded-xl border border-[#DCE4F0] px-4 text-sm font-bold text-[#0F172A] hover:bg-[#EEF3FA] disabled:opacity-50 dark:border-[#253352] dark:text-[#F8FAFC]"
          >
            Skip for now
          </button>
        </div>
      </div>
    </div>
  );
}
