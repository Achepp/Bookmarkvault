export const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export const ALLOWED_FILE_MIMES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "text/csv",
  "text/markdown",
  "application/json",
  "application/zip",
  "application/x-zip-compressed",
]);

export function getMaxUploadSizeBytes(): number {
  const mb = Number(process.env.MAX_UPLOAD_SIZE_MB ?? "25");
  const safeMb = Number.isFinite(mb) && mb > 0 ? mb : 25;
  return safeMb * 1024 * 1024;
}

export function detectMimeFromBuffer(buf: Buffer, fallbackMime?: string, fileName?: string): string | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    buf.length >= 6 &&
    (buf.subarray(0, 6).toString("ascii") === "GIF87a" ||
      buf.subarray(0, 6).toString("ascii") === "GIF89a")
  ) {
    return "image/gif";
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  if (buf.length >= 5 && buf.subarray(0, 5).toString("ascii") === "%PDF-") {
    return "application/pdf";
  }
  // ZIP & OOXML (docx, xlsx, pptx) share PK\x03\x04 signature
  if (buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) {
    if (fallbackMime && ALLOWED_FILE_MIMES.has(fallbackMime)) {
      return fallbackMime;
    }
    const ext = fileName?.split(".").pop()?.toLowerCase();
    if (ext === "docx") return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    if (ext === "xlsx") return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    if (ext === "pptx") return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
    return "application/zip";
  }
  // Legacy Microsoft Office OLE2 Compound Document
  if (
    buf.length >= 8 &&
    buf[0] === 0xd0 &&
    buf[1] === 0xcf &&
    buf[2] === 0x11 &&
    buf[3] === 0xe0 &&
    buf[4] === 0xa1 &&
    buf[5] === 0xb1 &&
    buf[6] === 0x1a &&
    buf[7] === 0xe1
  ) {
    if (fallbackMime && ALLOWED_FILE_MIMES.has(fallbackMime)) {
      return fallbackMime;
    }
    const ext = fileName?.split(".").pop()?.toLowerCase();
    if (ext === "doc") return "application/msword";
    if (ext === "xls") return "application/vnd.ms-excel";
    if (ext === "ppt") return "application/vnd.ms-powerpoint";
    return "application/msword";
  }

  // Plain text / CSV / Markdown / JSON check (no null bytes in sample)
  const sample = buf.subarray(0, Math.min(buf.length, 4096));
  const hasNullByte = sample.includes(0x00);
  if (!hasNullByte) {
    const ext = fileName?.split(".").pop()?.toLowerCase();
    if (ext === "csv" || fallbackMime === "text/csv") return "text/csv";
    if (ext === "json" || fallbackMime === "application/json") return "application/json";
    if (ext === "md" || fallbackMime === "text/markdown") return "text/markdown";
    if (ext === "txt" || fallbackMime === "text/plain") return "text/plain";
  }

  return null;
}

export function validateUploadPayload(params: {
  kind: "image" | "file";
  buffer: Buffer;
  declaredMime: string;
  fileName: string;
}): { ok: true; mimeType: string } | { ok: false; error: string } {
  const { kind, buffer, declaredMime, fileName } = params;
  const maxBytes = getMaxUploadSizeBytes();

  if (buffer.byteLength === 0) {
    return { ok: false, error: "The selected file is empty." };
  }

  if (buffer.byteLength > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return { ok: false, error: `File exceeds the ${maxMb} MB upload limit.` };
  }

  const lowerName = fileName.toLowerCase();
  const lowerMime = declaredMime.toLowerCase();
  if (
    lowerMime === "image/heic" ||
    lowerMime === "image/heif" ||
    lowerName.endsWith(".heic") ||
    lowerName.endsWith(".heif")
  ) {
    return {
      ok: false,
      error: "HEIC/HEIF conversion is not enabled in this MVP. Export or convert the image to JPG, PNG, or WEBP first.",
    };
  }

  const detectedMime = detectMimeFromBuffer(buffer, lowerMime, fileName);
  if (!detectedMime) {
    return {
      ok: false,
      error: "Unrecognized or unsupported file signature. Allowed formats: JPG, PNG, WEBP, GIF, PDF, Office docs, TXT, CSV, JSON, MD, and ZIP.",
    };
  }

  if (kind === "image" && !ALLOWED_IMAGE_MIMES.has(detectedMime)) {
    return {
      ok: false,
      error: "Selected file is not a supported image (JPG, PNG, WEBP, or GIF).",
    };
  }

  if (
    kind === "file" &&
    !ALLOWED_FILE_MIMES.has(detectedMime) &&
    !ALLOWED_IMAGE_MIMES.has(detectedMime)
  ) {
    return {
      ok: false,
      error: "This file type is not allowed by Bookmark Vault policy.",
    };
  }

  return { ok: true, mimeType: detectedMime };
}
