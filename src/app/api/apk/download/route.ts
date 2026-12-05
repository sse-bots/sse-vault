import { NextResponse } from "next/server";
import {
  DEFAULT_APK_REPO,
  fetchLatestApkRelease,
  getGitHubAuthHeaders,
} from "@/lib/apk-release";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// The APK is streamed through this function when the repo is private. Give the
// stream enough time to finish on slow mobile connections.
export const maxDuration = 60;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const requestedAssetId = Number(searchParams.get("assetId") || "0");
  let fileName = (searchParams.get("name") || "SSE-Vault.apk").replace(
    /[^a-zA-Z0-9._-]/g,
    "-"
  );

  const latest = await fetchLatestApkRelease();

  const token = (process.env.GITHUB_TOKEN || "").trim();
  if (!token) {
    return NextResponse.redirect(latest.apkUrl || latest.releaseUrl);
  }

  // Security: with a GitHub token configured this route proxies private release
  // assets. Only ever serve the APK of the latest published release, never an
  // arbitrary asset id (which could expose drafts or non-APK attachments).
  if (!latest.apkAssetId) {
    return NextResponse.redirect(latest.releaseUrl);
  }
  const assetId = latest.apkAssetId;
  if (latest.apkName && (!requestedAssetId || requestedAssetId !== assetId)) {
    fileName = latest.apkName;
  }

  const ghRes = await fetch(
    `https://api.github.com/repos/${DEFAULT_APK_REPO}/releases/assets/${assetId}`,
    {
      headers: {
        ...getGitHubAuthHeaders(),
        Accept: "application/octet-stream",
      },
      redirect: "follow",
      cache: "no-store",
    }
  );

  if (!ghRes.ok || !ghRes.body) {
    return NextResponse.json(
      { error: "Could not download APK asset from GitHub." },
      { status: 502 }
    );
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/vnd.android.package-archive",
    "Content-Disposition": `attachment; filename="${fileName}"`,
    "Cache-Control": "no-store",
  };

  // Forward the real size so the app can show an accurate progress bar and
  // detect truncated downloads. Skip it if the body was re-encoded upstream.
  const len = ghRes.headers.get("content-length");
  if (len && !ghRes.headers.get("content-encoding")) {
    headers["Content-Length"] = len;
  }

  return new NextResponse(ghRes.body, { status: 200, headers });
}
