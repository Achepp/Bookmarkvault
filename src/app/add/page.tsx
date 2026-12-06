"use client";

import React, { Suspense, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { AddBookmarkForm } from "@/components/vault/add-bookmark-sheet";
import { useVault } from "@/lib/data/vault-store";
import type { BookmarkType } from "@/types/bookmark";

function AddPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { mode, loading } = useVault();

  const rawType = searchParams.get("type");
  const initialType: BookmarkType =
    rawType === "image" || rawType === "file" ? rawType : "link";

  useEffect(() => {
    if (!loading && mode === "unauthenticated") {
      router.replace("/login");
    }
  }, [loading, mode, router]);

  return (
    <AppShell>
      <div className="mx-auto max-w-xl space-y-5">
        <header>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-base font-bold text-[#0F172A] hover:text-[#1D5FD6] dark:text-[#F8FAFC] dark:hover:text-[#60A5FA]"
          >
            <ChevronLeft className="h-5 w-5" />
            <span>Home · Add Bookmark</span>
          </Link>
        </header>

        <div className="rounded-2xl border border-[#DCE4F0] bg-white p-5 sm:p-6 dark:border-[#253352] dark:bg-[#131C2E]">
          <h1 className="text-xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            Add to Bookmark Vault
          </h1>
          <p className="mt-1 text-sm text-[#475569] dark:text-[#94A3B8]">
            Save a website link, upload an image, or store a file in your Google Drive.
          </p>

          <div className="mt-5">
            <AddBookmarkForm
              initialType={initialType}
              onSuccess={(id) => router.push(`/bookmarks/${id}`)}
              onCancel={() => router.back()}
            />
          </div>
        </div>
      </div>
    </AppShell>
  );
}

export default function AddPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#F4F7FC] dark:bg-[#0B1120]" />}>
      <AddPageContent />
    </Suspense>
  );
}
