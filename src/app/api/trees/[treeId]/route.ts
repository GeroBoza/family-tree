import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { requireMembership } from "@/lib/auth/permissions";
import { toErrorResponse } from "@/lib/api/errors";
import { treeUpdateSchema } from "@/lib/api/schemas";
import {
  deleteTree,
  getTreeSnapshot,
  leaveTree,
  updateTreeMeta,
} from "@/lib/services/trees";
import { signPhotoKeys } from "@/lib/services/photos";
import { formatDateRangeSummary } from "@/lib/domain/dates/format";
import { personBirthDate, personDeathDate } from "@/lib/domain/dates/person-dates";
import { computeFamilyLayout } from "@/lib/domain/layout/elk-layout";

type Ctx = { params: Promise<{ treeId: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  try {
    const session = await requireSession();
    const { treeId } = await ctx.params;
    const membership = await requireMembership(session.user.id, treeId, "VIEWER");
    const snapshot = await getTreeSnapshot(treeId);

    const photoMap = await signPhotoKeys(snapshot.people.map((p) => p.photoObjectKey));

    const people = snapshot.people.map((p) => {
      const birth = personBirthDate(p);
      const death = personDeathDate(p);
      const photo = p.photoObjectKey ? photoMap.get(p.photoObjectKey) : undefined;
      return {
        id: p.id,
        firstName: p.firstName,
        lastName: p.lastName,
        biography: p.biography,
        vitalStatus: p.vitalStatus,
        birth,
        death,
        dateSummary: formatDateRangeSummary(birth, death, p.vitalStatus),
        photoUrl: photo?.url ?? null,
        photoExpiresAt: photo?.expiresAt ?? null,
        photoObjectKey: undefined,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      };
    });

    const layout = await computeFamilyLayout({
      people: people.map((p) => ({
        id: p.id,
        firstName: p.firstName,
        lastName: p.lastName,
        vitalStatus: p.vitalStatus,
        birthSummary: p.dateSummary,
        photoUrl: p.photoUrl,
      })),
      parentLinks: snapshot.parentLinks.map((l) => ({
        parentId: l.parentId,
        childId: l.childId,
        role: l.role,
      })),
      partnerships: snapshot.partnerships.map((p) => ({
        id: p.id,
        personAId: p.personAId,
        personBId: p.personBId,
        type: p.type,
        status: p.status,
      })),
    });

    return NextResponse.json({
      tree: {
        id: snapshot.id,
        name: snapshot.name,
        description: snapshot.description,
        contentVersion: snapshot.contentVersion,
        updatedAt: snapshot.updatedAt,
      },
      role: membership.role,
      people,
      parentLinks: snapshot.parentLinks,
      partnerships: snapshot.partnerships,
      members:
        membership.role === "OWNER"
          ? snapshot.members.map((m) => ({
              id: m.id,
              role: m.role,
              joinedAt: m.joinedAt,
              user: m.user,
            }))
          : undefined,
      layout,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: Request, ctx: Ctx) {
  try {
    const session = await requireSession();
    const { treeId } = await ctx.params;
    const body = treeUpdateSchema.parse(await request.json());
    const tree = await updateTreeMeta(session.user.id, treeId, body);
    return NextResponse.json({ tree });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: Request, ctx: Ctx) {
  try {
    const session = await requireSession();
    const { treeId } = await ctx.params;
    const url = new URL(request.url);
    if (url.searchParams.get("leave") === "1") {
      await leaveTree(session.user.id, treeId);
      return NextResponse.json({ ok: true });
    }
    const result = await deleteTree(session.user.id, treeId);
    return NextResponse.json({ ok: true, deleted: result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
