export type ParentRole = "FATHER" | "MOTHER";
export type PartnershipType = "PARTNERSHIP" | "MARRIAGE";
export type PartnershipStatus =
  | "CURRENT"
  | "SEPARATED"
  | "DIVORCED"
  | "ENDED_BY_DEATH";

export type PersonNode = {
  id: string;
  firstName: string;
  lastName: string;
};

export type ParentChildLink = {
  id?: string;
  parentId: string;
  childId: string;
  role: ParentRole;
};

export type PartnershipLink = {
  id?: string;
  personAId: string;
  personBId: string;
  type: PartnershipType;
  status: PartnershipStatus;
};

export class FamilyRuleError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "FamilyRuleError";
    this.code = code;
  }
}
