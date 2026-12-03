import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { toErrorResponse } from "@/lib/api/errors";
import {
  createInvitation,
  listInvitations,
  revokeInvitation,
} from "@/lib/services/invitations";

type Ctx = { params: Promise<{ treeId: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  try {
    const session = await requireSession();
    const { treeId } = await ctx.params;
    const invitations = await listInvitations(treeId, session.user.id);
    return NextResponse.json({ invitations });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request, ctx: Ctx) {
  try {
    const session = await requireSession();
    const { treeId } = await ctx.params;
    const body = z
      .object({
        role: z.enum(["EDITOR", "VIEWER"]).optional(),
        expiresInDays: z.number().int().min(1).max(90).optional(),
      })
      .parse(await request.json().catch(() => ({})));

    const { invitation, token } = await createInvitation({
      treeId,
      userId: session.user.id,
      role: body.role,
      expiresInDays: body.expiresInDays,
    });

    const origin = new URL(request.url).origin;
    const url = `${origin}/invitar/${token}`;

    return NextResponse.json(
      {
        invitation: {
          id: invitation.id,
          role: invitation.role,
          expiresAt: invitation.expiresAt,
          createdAt: invitation.createdAt,
        },
        url,
        // token solo en la respuesta de creación para que el OWNER copie el enlace
        token,
      },
      { status: 201 },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: Request, ctx: Ctx) {
  try {
    const session = await requireSession();
    const { treeId } = await ctx.params;
    const body = z
      .object({ invitationId: z.string().min(1) })
      .parse(await request.json());
    await revokeInvitation(treeId, body.invitationId, session.user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
