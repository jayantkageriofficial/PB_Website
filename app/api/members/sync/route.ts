import { after, NextResponse } from "next/server";
import connectDB from "@/lib/db/connection";
import { runMemberBatch } from "@/lib/server/memberWorkBatch";
import { refreshPageData } from "@/lib/server/pageData";

export async function POST(request: Request) {
  const key = request.headers.get("x-api-key");
  if (!key || key !== process.env.SCRAPE_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!process.env.MONID_API_TOKEN?.trim()) {
    return NextResponse.json({ error: "Missing Monid configuration" }, { status: 503 });
  }

  const start = new URL(request.url).searchParams.get("start") === "true";
  const apply = process.env.MEMBER_WORK_APPLY === "true";
  await connectDB();
  after(async () => {
    try {
      const stats = await runMemberBatch({ start, apply });
      if (stats.updated) refreshPageData("members");
      if (stats.checked) console.log("[member-work]", { apply, ...stats });
    } catch (error) {
      console.error("[member-work] Batch stopped", error instanceof Error ? error.message : "Unknown error");
    }
  });
  return NextResponse.json({ message: "Member work queue triggered", apply }, { status: 202 });
}
