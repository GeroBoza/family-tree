import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { requireMembership } from "@/lib/auth/permissions";
import { toErrorResponse } from "@/lib/api/errors";
import { personWriteSchema } from "@/lib/api/schemas";
import { createPerson, createPersonWithRelation } from "@/lib/services/people";

type Ctx = { params: Promise<{ treeId: string }> };

const withRelationSchema = personWriteSchema.extend({
  relation: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("parent"),
      ofPersonId: z.string().min(1),
      role: z.enum(["FATHER", "MOTHER"]),
    }),
    z.object({
      kind: z.literal("child"),
      ofPersonId: z.string().min(1),
      role: z.enum(["FATHER", "MOTHER"]),
      additionalParentIds: z
        .array(
          z.object({
            id: z.string().min(1),
            role: z.enum(["FATHER", "MOTHER"]),
          }),
        )
        .optional(),
    }),
    z.object({
      kind: z.literal("partner"),
      ofPersonId: z.string().min(1),
      type: z.enum(["PARTNERSHIP", "MARRIAGE"]),
    }),
  ]).optional(),
});

export async function POST(request: Request, ctx: Ctx) {
  try {
    const session = await requireSession();
    const { treeId } = await ctx.params;
    await requireMembership(session.user.id, treeId, "EDITOR");
    const body = withRelationSchema.parse(await request.json());
    const { expectedVersion, relation, ...person } = body;

    if (relation) {
      const result = await createPersonWithRelation({
        treeId,
        expectedVersion,
        person,
        relation,
      });
      return NextResponse.json(result, { status: 201 });
    }

    const result = await createPerson(treeId, expectedVersion, person);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
