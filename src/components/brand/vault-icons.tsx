import React from "react";
import { FileText, Globe, Image as ImageIcon, Star, Folder } from "lucide-react";

export function VaultLogo({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="16" fill="#1D5FD6" />
      <path
        d="M15 21C15 18.2386 17.2386 16 20 16H27.2C28.5 16 29.7 16.5 30.6 17.4L33.5 20H44C46.7614 20 49 22.2386 49 25V44C49 46.7614 46.7614 49 44 49H20C17.2386 49 15 46.7614 15 44V21Z"
        fill="#FACC15"
      />
      <rect x="15" y="23" width="34" height="26" rx="5" fill="#F59E0B" />
      <path
        d="M27.5 27.5C27.5 26.3954 28.3954 25.5 29.5 25.5H34.5C35.6046 25.5 36.5 26.3954 36.5 27.5V42.5L32 39.2L27.5 42.5V27.5Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export function GoogleDriveGlyph({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 87.3 78"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z"
        fill="#0066da"
      />
      <path
        d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0 -1.2 4.5h27.5z"
        fill="#00ac47"
      />
      <path
        d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z"
        fill="#ea4335"
      />
      <path
        d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z"
        fill="#00832d"
      />
      <path
        d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z"
        fill="#2684fc"
      />
      <path
        d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z"
        fill="#ffba00"
      />
    </svg>
  );
}

export type FolderBadgeVariant = "link" | "image" | "file" | "favorite" | "folder";

export function FolderBadgeIcon({
  variant = "folder",
  size = 48,
  tintColor,
}: {
  variant?: FolderBadgeVariant;
  size?: number;
  tintColor?: string;
}) {
  const badgeConfig: Record<
    FolderBadgeVariant,
    { bg: string; icon: React.ReactNode }
  > = {
    link: {
      bg: "#1D5FD6",
      icon: <Globe className="h-3.5 w-3.5 text-white" strokeWidth={2.25} />,
    },
    image: {
      bg: "#0EA5E9",
      icon: <ImageIcon className="h-3.5 w-3.5 text-white" strokeWidth={2.25} />,
    },
    file: {
      bg: "#5B4AD1",
      icon: <FileText className="h-3.5 w-3.5 text-white" strokeWidth={2.25} />,
    },
    favorite: {
      bg: "#DC2626",
      icon: <Star className="h-3.5 w-3.5 fill-white text-white" strokeWidth={2} />,
    },
    folder: {
      bg: "#0F172A",
      icon: <Folder className="h-3.5 w-3.5 text-white" strokeWidth={2.25} />,
    },
  };

  const badge = badgeConfig[variant];
  const frontFill = tintColor || "#FBBF24";
  const backFill = tintColor ? tintColor : "#F59E0B";

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 56 56"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M6 15C6 11.6863 8.68629 9 12 9H21.2C22.9 9 24.5 9.7 25.6 11L28.2 14H44C47.3137 14 50 16.6863 50 20V41C50 44.3137 47.3137 47 44 47H12C8.68629 47 6 44.3137 6 41V15Z"
          fill={backFill}
          opacity="0.92"
        />
        <rect x="6" y="17" width="44" height="30" rx="6" fill={frontFill} />
        <rect x="10" y="21" width="36" height="3" rx="1.5" fill="#FEF3C7" opacity="0.55" />
      </svg>
      <span
        className="absolute -bottom-0.5 -left-0.5 flex h-6 w-6 items-center justify-center rounded-lg border-2 border-white shadow-sm dark:border-[#131C2E]"
        style={{ backgroundColor: badge.bg }}
      >
        {badge.icon}
      </span>
    </div>
  );
}
