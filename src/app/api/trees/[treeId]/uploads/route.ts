import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { requireMembership } from "@/lib/auth/permissions";
import { toErrorResponse } from "@/lib/api/errors";
import { confirmUpload, initiateUpload } from "@/lib/services/uploads";

type Ctx = { params: Promise<{ treeId: string }> };

export async function POST(request: Request, ctx: Ctx) {
  try {
    const session = await requireSession();
    const { treeId } = await ctx.params;
    await requireMembership(session.user.id, treeId, "EDITOR");
    const body = await request.json();

    if (body?.action === "confirm") {
      const input = z
        .object({
          action: z.literal("confirm"),
          uploadId: z.string().min(1),
          personId: z.string().min(1),
          expectedVersion: z.number().int().positive(),
        })
        .parse(body);
      const result = await confirmUpload({
        treeId,
        userId: session.user.id,
        uploadId: input.uploadId,
        personId: input.personId,
        expectedVersion: input.expectedVersion,
      });
      return NextResponse.json(result);
    }

    const input = z
      .object({
        contentType: z.string().min(1),
        byteSize: z.number().int().positive(),
      })
      .parse(body);

    const result = await initiateUpload({
      treeId,
      userId: session.user.id,
      contentType: input.contentType,
      byteSize: input.byteSize,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
