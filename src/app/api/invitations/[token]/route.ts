import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { toErrorResponse } from "@/lib/api/errors";
import {
  acceptInvitation,
  previewInvitation,
} from "@/lib/services/invitations";

type Ctx = { params: Promise<{ token: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  try {
    const { token } = await ctx.params;
    const preview = await previewInvitation(token);
    return NextResponse.json(preview);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(_request: Request, ctx: Ctx) {
  try {
    const session = await requireSession();
    const { token } = await ctx.params;
    const result = await acceptInvitation(token, session.user.id);
    return NextResponse.json(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
