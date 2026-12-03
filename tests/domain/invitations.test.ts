import { describe, expect, it } from "vitest";
import {
  generateInviteToken,
  hashInviteToken,
} from "@/lib/domain/invitations/token";

describe("tokens de invitación", () => {
  it("genera tokens robustos y hashea de forma estable", () => {
    const token = generateInviteToken();
    expect(token.length).toBeGreaterThanOrEqual(40);
    expect(hashInviteToken(token)).toBe(hashInviteToken(token));
    expect(hashInviteToken(token)).not.toBe(token);
    expect(hashInviteToken(token)).not.toBe(hashInviteToken(token + "x"));
  });
});
