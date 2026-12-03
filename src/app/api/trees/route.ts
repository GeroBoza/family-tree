import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { toErrorResponse } from "@/lib/api/errors";
import { treeCreateSchema } from "@/lib/api/schemas";
import { createTree, listTreesForUser } from "@/lib/services/trees";
import { importTreeBackup } from "@/lib/services/backup";

export async function GET() {
  try {
    const session = await requireSession();
    const trees = await listTreesForUser(session.user.id);
    return NextResponse.json({ trees });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const body = await request.json();

    if (body?.importBackup) {
      const result = await importTreeBackup(session.user.id, body.importBackup);
      return NextResponse.json(result, { status: 201 });
    }

    const input = treeCreateSchema.parse(body);
    const tree = await createTree(session.user.id, input);
    return NextResponse.json({ tree }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
