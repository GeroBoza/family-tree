import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { requireMembership } from "@/lib/auth/permissions";
import { toErrorResponse } from "@/lib/api/errors";
import { addParentChild, removeParentChild } from "@/lib/services/people";

type Ctx = { params: Promise<{ treeId: string }> };

export async function POST(request: Request, ctx: Ctx) {
  try {
    const session = await requireSession();
    const { treeId } = await ctx.params;
    await requireMembership(session.user.id, treeId, "EDITOR");
    const body = z
      .object({
        expectedVersion: z.number().int().positive(),
        parentId: z.string().min(1),
        childId: z.string().min(1),
        role: z.enum(["FATHER", "MOTHER"]),
      })
      .parse(await request.json());
    const result = await addParentChild({ treeId, ...body });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: Request, ctx: Ctx) {
  try {
    const session = await requireSession();
    const { treeId } = await ctx.params;
    await requireMembership(session.user.id, treeId, "EDITOR");
    const body = z
      .object({
        expectedVersion: z.number().int().positive(),
        linkId: z.string().min(1),
      })
      .parse(await request.json());
    const result = await removeParentChild({ treeId, ...body });
    return NextResponse.json(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
