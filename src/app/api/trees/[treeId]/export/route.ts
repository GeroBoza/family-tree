import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { requireMembership } from "@/lib/auth/permissions";
import { toErrorResponse } from "@/lib/api/errors";
import { exportTreeBackup } from "@/lib/services/backup";

type Ctx = { params: Promise<{ treeId: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  try {
    const session = await requireSession();
    const { treeId } = await ctx.params;
    await requireMembership(session.user.id, treeId, "VIEWER");
    const backup = await exportTreeBackup(treeId);
    return NextResponse.json(backup);
  } catch (error) {
    return toErrorResponse(error);
  }
}
