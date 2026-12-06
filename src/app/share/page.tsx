"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, Info, Share2 } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { AddBookmarkForm } from "@/components/vault/add-bookmark-sheet";
import { useVault } from "@/lib/data/vault-store";
import type { BookmarkType } from "@/types/bookmark";

interface SharedPayload {
  title?: string;
  text?: string;
  url?: string;
  files?: Array<{ key: string; name: string; type: string; size: number }>;
}

function extractUrlFromText(text: string): string {
  const match = text.match(/https?:\/\/[^\s]+/i);
  return match ? match[0] : "";
}

function ShareContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { mode, loading, enterLocalPreview } = useVault();

  const [ready, setReady] = useState(false);
  const [detectedType, setDetectedType] = useState<BookmarkType>("link");
  const [sharedUrl, setSharedUrl] = useState("");
  const [sharedTitle, setSharedTitle] = useState("");
  const [sharedNotes, setSharedNotes] = useState("");
  const [sharedFile, setSharedFile] = useState<File | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function hydrateSharedPayload() {
      const qUrl = searchParams.get("url") || "";
      const qTitle = searchParams.get("title") || "";
      const qText = searchParams.get("text") || "";
      const qErr = searchParams.get("error");
      const incoming = searchParams.get("incoming") === "1";

      if (qErr) {
        setShareError("Could not read the shared payload automatically. Use the manual form below.");
      }

      if (incoming && typeof caches !== "undefined") {
        try {
          const cache = await caches.open("bookmark-vault-share-v1");
          const metaRes = await cache.match("/__shared_payload.json");
          if (metaRes) {
            const payload = (await metaRes.json()) as SharedPayload;
            const resolvedUrl =
              payload.url || extractUrlFromText(payload.text || "") || qUrl;
            if (payload.files && payload.files.length > 0) {
              const first = payload.files[0];
              const fileRes = await cache.match(first.key);
              if (fileRes) {
                const blob = await fileRes.blob();
                const fileObj = new File([blob], first.name, { type: first.type });
                if (active) {
                  setSharedFile(fileObj);
                  setDetectedType(first.type.startsWith("image/") ? "image" : "file");
                  setSharedTitle(payload.title || first.name);
                  setSharedNotes(payload.text || "");
                }
              }
            } else if (active) {
              setDetectedType("link");
              setSharedUrl(resolvedUrl);
              setSharedTitle(payload.title || "");
              setSharedNotes(
                payload.text && payload.text !== resolvedUrl ? payload.text : ""
              );
            }
            await cache.delete("/__shared_payload.json");
            for (const f of payload.files ?? []) {
              await cache.delete(f.key);
            }
          }
        } catch {
          if (active) {
            setShareError("Shared payload cache could not be read. Enter details manually below.");
          }
        }
      } else {
        const resolvedUrl = qUrl || extractUrlFromText(qText);
        if (active) {
          setDetectedType("link");
          setSharedUrl(resolvedUrl);
          setSharedTitle(qTitle);
          setSharedNotes(qText && qText !== resolvedUrl ? qText : "");
        }
      }

      if (active) setReady(true);
    }

    void hydrateSharedPayload();
    return () => {
      active = false;
    };
  }, [searchParams]);

  if (!loading && mode === "unauthenticated") {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F4F7FC] p-4 dark:bg-[#0B1120]">
        <div className="w-full max-w-md rounded-2xl border border-[#DCE4F0] bg-white p-6 text-center dark:border-[#253352] dark:bg-[#131C2E]">
          <Share2 className="mx-auto h-10 w-10 text-[#1D5FD6]" />
          <h1 className="mt-3 text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Save Shared Item
          </h1>
          <p className="mt-1.5 text-sm text-[#475569] dark:text-[#94A3B8]">
            Sign in with Google or continue in Local Preview Mode to finish saving this shared item.
          </p>
          <div className="mt-5 flex flex-col gap-2.5">
            <Link
              href="/login?next=/share"
              className="flex min-h-[44px] items-center justify-center rounded-xl bg-[#1D5FD6] px-4 text-sm font-bold text-white"
            >
              Sign in to Bookmark Vault
            </Link>
            <button
              type="button"
              onClick={() => void enterLocalPreview()}
              className="min-h-[44px] rounded-xl border border-[#DCE4F0] px-4 text-sm font-bold text-[#0F172A] dark:border-[#253352] dark:text-[#F8FAFC]"
            >
              Continue in Local Preview
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-xl space-y-5">
        <header>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-base font-bold text-[#0F172A] hover:text-[#1D5FD6] dark:text-[#F8FAFC] dark:hover:text-[#60A5FA]"
          >
            <ChevronLeft className="h-5 w-5" />
            <span>Home · Save Shared Item</span>
          </Link>
        </header>

        <div className="rounded-2xl border border-[#DCE4F0] bg-[#EEF3FA] p-4 text-xs text-[#0F172A] dark:border-[#253352] dark:bg-[#1B2740] dark:text-[#F8FAFC]">
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1D5FD6] dark:text-[#60A5FA]" />
            <div className="space-y-1">
              <p className="font-bold">Web Share Target Compatibility</p>
              <p className="text-[#475569] dark:text-[#94A3B8]">
                Direct sharing from mobile share sheets requires installing Bookmark Vault as a PWA on supported browsers (such as Chrome on Android). If your browser or source app does not support sharing files directly, open Bookmark Vault and use Add Link or Upload instead.
              </p>
            </div>
          </div>
        </div>

        {shareError && (
          <p className="rounded-xl bg-[#FEF3C7] px-3.5 py-2.5 text-xs font-semibold text-[#B45309] dark:bg-[#78350F]/40 dark:text-[#FCD34D]">
            {shareError}
          </p>
        )}

        <div className="rounded-2xl border border-[#DCE4F0] bg-white p-5 sm:p-6 dark:border-[#253352] dark:bg-[#131C2E]">
          <h1 className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Confirm Shared Item
          </h1>
          <p className="mt-1 text-sm text-[#475569] dark:text-[#94A3B8]">
            Review the detected type, adjust the title or folder, and save to your library.
          </p>

          <div className="mt-5">
            {ready ? (
              <AddBookmarkForm
                key={`${detectedType}-${sharedUrl}-${sharedFile?.name || "none"}`}
                initialType={detectedType}
                initialUrl={sharedUrl}
                initialTitle={sharedTitle}
                initialNotes={sharedNotes}
                initialFile={sharedFile}
                onSuccess={(id) => router.push(`/bookmarks/${id}`)}
                onCancel={() => router.push("/")}
              />
            ) : (
              <p className="py-6 text-center text-sm text-[#475569]">
                Preparing shared item...
              </p>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

export default function SharePage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#F4F7FC] dark:bg-[#0B1120]" />}>
      <ShareContent />
    </Suspense>
  );
}
