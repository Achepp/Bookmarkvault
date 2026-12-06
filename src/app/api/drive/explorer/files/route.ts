import { NextResponse } from "next/server";
import {
  browseDriveItems,
  createDriveSubfolder,
  uploadFileToDrive,
} from "@/lib/google/drive";
import {
  listAllConnectedDriveAccounts,
  resolveDriveAccountToken,
  writeCookieDriveAccount,
  type StoredDriveAccount,
} from "@/lib/google/drive-accounts";

const MAX_UPLOAD_BYTES =
  Math.max(1, Number(process.env.MAX_UPLOAD_SIZE_MB || "25")) * 1024 * 1024;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const accountId = searchParams.get("accountId")?.trim() || "all";
  const folderId = searchParams.get("folderId")?.trim() || "root";
  const query = searchParams.get("q")?.trim() || "";
  const pageToken = searchParams.get("pageToken")?.trim() || undefined;

  const { accounts, dbAccounts, cookieAccounts, userId } =
    await listAllConnectedDriveAccounts();
  if (accounts.length === 0) {
    return NextResponse.json({ items: [], nextPageToken: null });
  }

  const refreshedToSave: StoredDriveAccount[] = [];
  const existingIds = cookieAccounts.map((a) => a.id);

  try {
    if (accountId === "all") {
      const perAccountResults = await Promise.all(
        accounts.map(async (acc) => {
          try {
            const resolved = await resolveDriveAccountToken(acc.id, {
              dbAccounts,
              cookieAccounts,
              userId,
            });
            if (resolved.refreshedCookieAccount) {
              refreshedToSave.push(resolved.refreshedCookieAccount);
            }
            const listed = await browseDriveItems(resolved.accessToken, {
              folderId: query ? undefined : "root",
              query: query || undefined,
              pageSize: 30,
            });
            return listed.items.map((item) => ({
              ...item,
              accountId: acc.id,
              accountEmail: acc.email,
            }));
          } catch {
            return [];
          }
        })
      );

      const merged = perAccountResults.flat().sort((a, b) => {
        if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1;
        const tA = a.modifiedTime ? new Date(a.modifiedTime).getTime() : 0;
        const tB = b.modifiedTime ? new Date(b.modifiedTime).getTime() : 0;
        return tB - tA;
      });

      const response = NextResponse.json({ items: merged, nextPageToken: null });
      for (const acc of refreshedToSave) {
        writeCookieDriveAccount(response, acc, existingIds);
      }
      return response;
    }

    const targetAccount = accounts.find((a) => a.id === accountId);
    if (!targetAccount) {
      return NextResponse.json(
        { error: "Selected Google Drive account is not connected." },
        { status: 404 }
      );
    }

    const resolved = await resolveDriveAccountToken(accountId, {
      dbAccounts,
      cookieAccounts,
      userId,
    });
    if (resolved.refreshedCookieAccount) {
      refreshedToSave.push(resolved.refreshedCookieAccount);
    }

    const listed = await browseDriveItems(resolved.accessToken, {
      folderId: query ? undefined : folderId,
      query: query || undefined,
      pageToken,
      pageSize: 60,
    });

    const response = NextResponse.json({
      items: listed.items.map((item) => ({
        ...item,
        accountId: targetAccount.id,
        accountEmail: targetAccount.email,
      })),
      nextPageToken: listed.nextPageToken,
    });
    for (const acc of refreshedToSave) {
      writeCookieDriveAccount(response, acc, existingIds);
    }
    return response;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load Google Drive files.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") || "";
  const { accounts, dbAccounts, cookieAccounts, userId } =
    await listAllConnectedDriveAccounts();
  const existingIds = cookieAccounts.map((a) => a.id);

  if (contentType.includes("application/json")) {
    let body: {
      action?: string;
      accountId?: string;
      parentId?: string;
      name?: string;
    };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    if (body.action !== "create_folder" || !body.name?.trim() || !body.accountId) {
      return NextResponse.json(
        { error: "Account and folder name are required." },
        { status: 400 }
      );
    }

    const targetAccount = accounts.find((a) => a.id === body.accountId);
    if (!targetAccount) {
      return NextResponse.json(
        { error: "Google Drive account not found." },
        { status: 404 }
      );
    }

    try {
      const resolved = await resolveDriveAccountToken(body.accountId, {
        dbAccounts,
        cookieAccounts,
        userId,
      });
      const created = await createDriveSubfolder(
        resolved.accessToken,
        body.name.trim(),
        body.parentId?.trim() || "root"
      );

      const response = NextResponse.json(
        {
          item: {
            ...created,
            accountId: targetAccount.id,
            accountEmail: targetAccount.email,
          },
        },
        { status: 201 }
      );
      if (resolved.refreshedCookieAccount) {
        writeCookieDriveAccount(response, resolved.refreshedCookieAccount, existingIds);
      }
      return response;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to create Google Drive folder.";
      return NextResponse.json({ error: message }, { status: 502 });
    }
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid upload payload." }, { status: 400 });
  }

  const file = formData.get("file");
  const accountId = String(formData.get("accountId") || "").trim();
  const parentId = String(formData.get("parentId") || "").trim() || "root";

  if (!(file instanceof File) || !accountId) {
    return NextResponse.json(
      { error: "File and target Google Drive account are required." },
      { status: 400 }
    );
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      {
        error: `File exceeds the ${Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))} MB upload limit.`,
      },
      { status: 400 }
    );
  }

  const targetAccount = accounts.find((a) => a.id === accountId);
  if (!targetAccount) {
    return NextResponse.json(
      { error: "Google Drive account not found." },
      { status: 404 }
    );
  }

  try {
    const resolved = await resolveDriveAccountToken(accountId, {
      dbAccounts,
      cookieAccounts,
      userId,
    });
    const buffer = Buffer.from(await file.arrayBuffer());
    const uploaded = await uploadFileToDrive(resolved.accessToken, {
      buffer,
      fileName: file.name || "upload.bin",
      mimeType: file.type || "application/octet-stream",
      parentFolderId: parentId,
    });

    const response = NextResponse.json(
      {
        item: {
          id: uploaded.id,
          name: file.name,
          mimeType: file.type || "application/octet-stream",
          isFolder: false,
          size: buffer.byteLength,
          webViewLink: uploaded.webViewLink,
          iconLink: null,
          thumbnailLink: null,
          createdTime: new Date().toISOString(),
          modifiedTime: new Date().toISOString(),
          parents: [parentId],
          accountId: targetAccount.id,
          accountEmail: targetAccount.email,
        },
      },
      { status: 201 }
    );
    if (resolved.refreshedCookieAccount) {
      writeCookieDriveAccount(response, resolved.refreshedCookieAccount, existingIds);
    }
    return response;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to upload file to Google Drive.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
