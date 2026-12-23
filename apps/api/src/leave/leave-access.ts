// Who may see and decide leave requests, as Prisma filters. Owners see their own; lv.team adds the people who
// report to you and lv.all the whole company. Drafts stay private, and nobody decides their own request.
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { peopleWhere } from '../authorization/people-scope.js';
import type { Prisma } from '../generated/prisma/client.js';

/** Requests the actor reviews (lv.team: your own team; lv.all: everyone). */
export function reviewableBy(actor: AuthenticatedUser): Prisma.LeaveRequestWhereInput {
  return {
    userId: { not: actor.id },
    status: { not: 'draft' },
    user: peopleWhere(actor, 'leaveRequests'),
  };
}

export function visibleTo(actor: AuthenticatedUser): Prisma.LeaveRequestWhereInput {
  const own: Prisma.LeaveRequestWhereInput = { userId: actor.id };
  const reviews = actor.permissions.has('lv.team') || actor.permissions.has('lv.all');
  return reviews ? { OR: [own, reviewableBy(actor)] } : own;
}
