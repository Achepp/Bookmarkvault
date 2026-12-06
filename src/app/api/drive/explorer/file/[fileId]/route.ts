import { NextResponse } from "next/server";
import {
  fetchDriveFileStream,
  getDriveFileMetadata,
  renameDriveFile,
  trashDriveFile,
  updateDriveFileContent,
} from "@/lib/google/drive";
import {
  readCookieDriveAccounts,
  resolveDriveAccountToken,
  writeCookieDriveAccount,
} from "@/lib/google/drive-accounts";

const MAX_TEXT_EDIT_BYTES = 2 * 1024 * 1024; // 2 MB

export async function GET(
  request: Request,
  context: { params: Promise<{ fileId: string }> }
) {
  const { fileId } = await context.params;
  const { searchParams } = new URL(request.url);
  const accountId = searchParams.get("accountId")?.trim() || "";
  const mode = searchParams.get("mode")?.trim() || "stream";

  if (!accountId) {
    return NextResponse.json({ error: "accountId is required." }, { status: 400 });
  }

  const cookieAccounts = await readCookieDriveAccounts();
  const existingIds = cookieAccounts.map((a) => a.id);

  try {
    const resolved = await resolveDriveAccountToken(accountId, { cookieAccounts });
    const meta = await getDriveFileMetadata(resolved.accessToken, fileId);

    if (mode === "text") {
      if (meta.size && meta.size > MAX_TEXT_EDIT_BYTES) {
        return NextResponse.json(
          { error: "File is larger than 2 MB and cannot be opened in the text editor." },
          { status: 400 }
        );
      }

      const upstream = await fetchDriveFileStream(resolved.accessToken, fileId);
      if (!upstream.ok) {
        return NextResponse.json(
          { error: "Could not read text content from Google Drive." },
          { status: 502 }
        );
      }
      const content = await upstream.text();
      const response = NextResponse.json({
        id: meta.id,
        name: meta.name,
        mimeType: meta.mimeType,
        size: meta.size,
        modifiedTime: meta.modifiedTime,
        content,
      });
      if (resolved.refreshedCookieAccount) {
        writeCookieDriveAccount(response, resolved.refreshedCookieAccount, existingIds);
      }
      return response;
    }

    if (meta.mimeType.startsWith("application/vnd.google-apps.") && meta.webViewLink) {
      const response = NextResponse.redirect(meta.webViewLink);
      if (resolved.refreshedCookieAccount) {
        writeCookieDriveAccount(response, resolved.refreshedCookieAccount, existingIds);
      }
      return response;
    }

    const upstream = await fetchDriveFileStream(resolved.accessToken, fileId);
    if (!upstream.ok || !upstream.body) {
      return NextResponse.json(
        { error: "Unable to read file from Google Drive." },
        { status: upstream.status === 404 ? 404 : 502 }
      );
    }

    const safeFileName = (meta.name || "drive-file").replace(/["\r\n]/g, "_");
    const headers = new Headers();
    headers.set(
      "Content-Type",
      meta.mimeType || upstream.headers.get("content-type") || "application/octet-stream"
    );
    headers.set(
      "Content-Disposition",
      `${mode === "download" ? "attachment" : "inline"}; filename="${safeFileName}"`
    );
    headers.set("Cache-Control", "private, no-store");

    const response = new NextResponse(upstream.body, { status: 200, headers });
    if (resolved.refreshedCookieAccount) {
      writeCookieDriveAccount(response, resolved.refreshedCookieAccount, existingIds);
    }
    return response;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to read Google Drive file.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ fileId: string }> }
) {
  const { fileId } = await context.params;
  let body: {
    accountId?: string;
    name?: string;
    content?: string;
    mimeType?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const accountId = body.accountId?.trim() || "";
  if (!accountId) {
    return NextResponse.json({ error: "accountId is required." }, { status: 400 });
  }

  const cookieAccounts = await readCookieDriveAccounts();
  const existingIds = cookieAccounts.map((a) => a.id);

  try {
    const resolved = await resolveDriveAccountToken(accountId, { cookieAccounts });
    let updatedMeta = null;

    if (typeof body.name === "string" && body.name.trim()) {
      updatedMeta = await renameDriveFile(
        resolved.accessToken,
        fileId,
        body.name.trim()
      );
    }

    if (typeof body.content === "string") {
      const saved = await updateDriveFileContent(
        resolved.accessToken,
        fileId,
        body.content,
        body.mimeType || updatedMeta?.mimeType || "text/plain; charset=utf-8"
      );
      if (!updatedMeta) {
        updatedMeta = await getDriveFileMetadata(resolved.accessToken, fileId);
      } else {
        updatedMeta = {
          ...updatedMeta,
          size: saved.size ?? updatedMeta.size,
          modifiedTime: saved.modifiedTime ?? updatedMeta.modifiedTime,
        };
      }
    }

    if (!updatedMeta) {
      return NextResponse.json(
        { error: "Provide a new name or updated content." },
        { status: 400 }
      );
    }

    const response = NextResponse.json({
      item: {
        ...updatedMeta,
        accountId,
        accountEmail: resolved.email,
      },
    });
    if (resolved.refreshedCookieAccount) {
      writeCookieDriveAccount(response, resolved.refreshedCookieAccount, existingIds);
    }
    return response;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update Google Drive file.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ fileId: string }> }
) {
  const { fileId } = await context.params;
  const { searchParams } = new URL(request.url);
  const accountId = searchParams.get("accountId")?.trim() || "";

  if (!accountId) {
    return NextResponse.json({ error: "accountId is required." }, { status: 400 });
  }

  const cookieAccounts = await readCookieDriveAccounts();
  const existingIds = cookieAccounts.map((a) => a.id);

  try {
    const resolved = await resolveDriveAccountToken(accountId, { cookieAccounts });
    await trashDriveFile(resolved.accessToken, fileId);

    const response = NextResponse.json({ ok: true });
    if (resolved.refreshedCookieAccount) {
      writeCookieDriveAccount(response, resolved.refreshedCookieAccount, existingIds);
    }
    return response;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to move file to Trash.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
