import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { requireMembership } from "@/lib/auth/permissions";
import { toErrorResponse } from "@/lib/api/errors";
import { personWriteSchema } from "@/lib/api/schemas";
import { deletePerson, updatePerson } from "@/lib/services/people";
import { z } from "zod";

type Ctx = { params: Promise<{ treeId: string; personId: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  try {
    const session = await requireSession();
    const { treeId, personId } = await ctx.params;
    await requireMembership(session.user.id, treeId, "EDITOR");
    const body = personWriteSchema.parse(await request.json());
    const { expectedVersion, ...person } = body;
    const result = await updatePerson(treeId, personId, expectedVersion, person);
    return NextResponse.json(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: Request, ctx: Ctx) {
  try {
    const session = await requireSession();
    const { treeId, personId } = await ctx.params;
    await requireMembership(session.user.id, treeId, "EDITOR");
    const body = z
      .object({ expectedVersion: z.number().int().positive() })
      .parse(await request.json());
    const result = await deletePerson(treeId, personId, body.expectedVersion);
    return NextResponse.json(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
