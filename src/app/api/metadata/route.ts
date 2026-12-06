import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { normalizeAndValidateUrl, safeFetchHtml } from "@/lib/security/url-validator";

const BodySchema = z.object({
  url: z.string().min(1).max(2048),
});

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function extractMetaTag(html: string, keys: string[]): string | null {
  for (const key of keys) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const patterns = [
      new RegExp(
        `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]*content=["']([^"']+)["'][^>]*>`,
        "i"
      ),
      new RegExp(
        `<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${escaped}["'][^>]*>`,
        "i"
      ),
    ];
    for (const pattern of patterns) {
      const match = html.match(pattern);
      if (match?.[1]) {
        return decodeHtmlEntities(match[1]);
      }
    }
  }
  return null;
}

function extractTitle(html: string): string | null {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (match?.[1]) {
    const cleaned = decodeHtmlEntities(match[1]);
    return cleaned || null;
  }
  return null;
}

function extractFavicon(html: string, baseUrl: string): string | null {
  const match =
    html.match(/<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]*href=["']([^"']+)["'][^>]*>/i) ||
    html.match(/<link[^>]+href=["']([^"']+)["'][^>]*rel=["'][^"']*icon[^"']*["'][^>]*>/i);
  try {
    if (match?.[1]) {
      return new URL(match[1], baseUrl).toString();
    }
    const u = new URL(baseUrl);
    return `${u.origin}/favicon.ico`;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`metadata:${ip}`, { limit: 25, windowMs: 60_000 });
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many metadata requests. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  let parsedBody: z.infer<typeof BodySchema>;
  try {
    const json = await request.json();
    parsedBody = BodySchema.parse(json);
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  let normalizedUrl: URL;
  try {
    normalizedUrl = normalizeAndValidateUrl(parsedBody.url);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid URL." },
      { status: 400 }
    );
  }

  const fallback = {
    url: normalizedUrl.toString(),
    domain: normalizedUrl.hostname.replace(/^www\./, ""),
    title: normalizedUrl.hostname.replace(/^www\./, ""),
    description: null as string | null,
    image: null as string | null,
    siteName: normalizedUrl.hostname.replace(/^www\./, ""),
    favicon: `${normalizedUrl.origin}/favicon.ico`,
  };

  try {
    const { finalUrl, html, contentType } = await safeFetchHtml(normalizedUrl.toString());
    const finalParsed = new URL(finalUrl);
    const domain = finalParsed.hostname.replace(/^www\./, "");

    if (!contentType.toLowerCase().includes("html") && !html) {
      return NextResponse.json({
        ...fallback,
        url: finalUrl,
        domain,
        title: domain,
      });
    }

    const ogTitle = extractMetaTag(html, ["og:title", "twitter:title"]);
    const docTitle = extractTitle(html);
    const description = extractMetaTag(html, [
      "og:description",
      "twitter:description",
      "description",
    ]);
    const rawImage = extractMetaTag(html, ["og:image", "twitter:image", "twitter:image:src"]);
    const siteName = extractMetaTag(html, ["og:site_name"]) || domain;

    let resolvedImage: string | null = null;
    if (rawImage) {
      try {
        const imgUrl = new URL(rawImage, finalUrl);
        if (imgUrl.protocol === "http:" || imgUrl.protocol === "https:") {
          resolvedImage = imgUrl.toString();
        }
      } catch {
        resolvedImage = null;
      }
    }

    return NextResponse.json({
      url: finalUrl,
      domain,
      title: ogTitle || docTitle || domain,
      description,
      image: resolvedImage,
      siteName,
      favicon: extractFavicon(html, finalUrl),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Metadata unavailable";
    const lower = msg.toLowerCase();
    // Reject explicitly blocked SSRF / private IP / dangerous scheme URLs with 400
    if (
      lower.includes("private") ||
      lower.includes("local or internal") ||
      lower.includes("unsupported url scheme") ||
      lower.includes("restricted ip")
    ) {
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    // For unreachable public sites or timeouts, return graceful URL fallback per PRD 5.2
    return NextResponse.json({
      ...fallback,
      warning: "Live preview could not be fetched; using domain fallback.",
    });
  }
}
