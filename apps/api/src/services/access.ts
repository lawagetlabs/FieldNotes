import { MemberRole } from "../generated/prisma/client";
import { database } from "../config/database";
import { HttpError } from "../middleware/errors";

export async function requireInvestigationAccess(userId: string, investigationId: string): Promise<void> {
  const membership = await database.investigationMember.findUnique({
    where: { investigationId_userId: { investigationId, userId } },
    select: { userId: true }
  });
  if (!membership) throw new HttpError(404, "Investigation not found");
}

export async function requirePublicationRole(
  userId: string,
  publicationId: string,
  roles: MemberRole[]
): Promise<void> {
  const membership = await database.publicationMember.findUnique({
    where: { publicationId_userId: { publicationId, userId } },
    select: { role: true }
  });
  if (!membership || !roles.includes(membership.role)) {
    throw new HttpError(403, "You do not have permission to manage this publication");
  }
}

export function toPublicSource<T extends { descriptionCipher: string }>(source: T) {
  const { descriptionCipher: _privateDescription, ...publicFields } = source;
  return publicFields;
}
