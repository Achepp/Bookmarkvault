import dns from "node:dns/promises";
import net from "node:net";

const BLOCKED_SCHEMES = new Set(["javascript:", "data:", "file:", "vbscript:", "blob:"]);

export function normalizeAndValidateUrl(rawUrl: string): URL {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error("Please enter a URL.");
  }

  const lower = trimmed.toLowerCase();
  for (const scheme of BLOCKED_SCHEMES) {
    if (lower.startsWith(scheme)) {
      throw new Error(`Unsupported URL scheme (${scheme}). Only HTTP and HTTPS links are allowed.`);
    }
  }

  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
  const candidate = hasScheme ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error("Enter a valid website URL (for example, https://example.com).");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only HTTP and HTTPS URLs are supported.");
  }

  if (!parsed.hostname || parsed.hostname.length > 253) {
    throw new Error("URL hostname is invalid.");
  }

  return parsed;
}

function ipv4ToInt(ip: string): number {
  const parts = ip.split(".").map(Number);
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function inCidr4(ip: string, network: string, prefix: number): boolean {
  const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(network) & mask);
}

export function isPrivateOrForbiddenIp(ip: string): boolean {
  let normalized = ip.toLowerCase().trim();
  if (normalized.startsWith("::ffff:")) {
    normalized = normalized.slice(7);
  }

  const version = net.isIP(normalized);
  if (version === 4) {
    return (
      inCidr4(normalized, "0.0.0.0", 8) ||
      inCidr4(normalized, "10.0.0.0", 8) ||
      inCidr4(normalized, "100.64.0.0", 10) ||
      inCidr4(normalized, "127.0.0.0", 8) ||
      inCidr4(normalized, "169.254.0.0", 16) ||
      inCidr4(normalized, "172.16.0.0", 12) ||
      inCidr4(normalized, "192.0.0.0", 24) ||
      inCidr4(normalized, "192.0.2.0", 24) ||
      inCidr4(normalized, "192.168.0.0", 16) ||
      inCidr4(normalized, "198.18.0.0", 15) ||
      inCidr4(normalized, "198.51.100.0", 24) ||
      inCidr4(normalized, "203.0.113.0", 24) ||
      inCidr4(normalized, "224.0.0.0", 4) ||
      inCidr4(normalized, "240.0.0.0", 4)
    );
  }

  if (version === 6) {
    if (normalized === "::" || normalized === "::1") return true;
    // Link-local fe80::/10
    if (/^fe[89ab][0-9a-f]:/i.test(normalized)) return true;
    // Unique local fc00::/7
    if (/^f[cd][0-9a-f]{2}:/i.test(normalized)) return true;
    // Multicast ff00::/8
    if (/^ff[0-9a-f]{2}:/i.test(normalized)) return true;
    // IPv4-compatible / 6to4 / Teredo private checks
    if (normalized.startsWith("::") && normalized.includes(".")) {
      const v4 = normalized.split(":").pop();
      if (v4 && net.isIP(v4) === 4) return isPrivateOrForbiddenIp(v4);
    }
    return false;
  }

  return true;
}

export async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  const parsed = normalizeAndValidateUrl(rawUrl);
  const host = parsed.hostname.toLowerCase();

  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".arpa") ||
    host === "metadata.google.internal"
  ) {
    throw new Error("Local or internal hostnames cannot be fetched.");
  }

  if (net.isIP(host)) {
    if (isPrivateOrForbiddenIp(host)) {
      throw new Error("Private or link-local IP addresses cannot be fetched.");
    }
    return parsed;
  }

  let resolved: Array<{ address: string; family: number }>;
  try {
    resolved = await dns.lookup(host, { all: true });
  } catch {
    throw new Error("Could not resolve the destination hostname.");
  }

  if (!resolved.length) {
    throw new Error("Could not resolve the destination hostname.");
  }

  for (const record of resolved) {
    if (isPrivateOrForbiddenIp(record.address)) {
      throw new Error("Destination resolves to a private or restricted IP range.");
    }
  }

  return parsed;
}

export async function safeFetchHtml(
  rawUrl: string,
  options: { timeoutMs?: number; maxBytes?: number; maxRedirects?: number } = {}
): Promise<{ finalUrl: string; html: string; contentType: string }> {
  const timeoutMs = options.timeoutMs ?? 5000;
  const maxBytes = options.maxBytes ?? 1_500_000;
  const maxRedirects = options.maxRedirects ?? 3;

  let currentUrl = (await assertSafePublicUrl(rawUrl)).toString();

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(currentUrl, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "BookmarkVaultBot/1.0 (+https://bookmarkvault.app)",
          Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        if (!location) {
          throw new Error("Redirect location missing.");
        }
        const nextUrl = new URL(location, currentUrl).toString();
        currentUrl = (await assertSafePublicUrl(nextUrl)).toString();
        continue;
      }

      if (!res.ok) {
        throw new Error(`Site returned HTTP ${res.status}`);
      }

      const contentType = res.headers.get("content-type") ?? "";
      const reader = res.body?.getReader();
      if (!reader) {
        return { finalUrl: currentUrl, html: "", contentType };
      }

      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > maxBytes) {
            chunks.push(value.subarray(0, Math.max(0, value.byteLength - (total - maxBytes))));
            await reader.cancel();
            break;
          }
          chunks.push(value);
        }
      }

      const buffer = Buffer.concat(chunks);
      return {
        finalUrl: currentUrl,
        html: buffer.toString("utf8"),
        contentType,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error("Too many redirects while reading metadata.");
}
