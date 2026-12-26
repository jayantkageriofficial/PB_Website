import type { Types } from "mongoose";
import Members, { type Members as Member } from "../db/models/members.ts";
import { lookup, previewWork, profileSlug } from "./memberWork.ts";

const LIMIT = 30;

type LinkedMember = { _id: Types.ObjectId | string; linkedInUrl?: string };
type QueueEntry = {
  _id: Types.ObjectId | string;
  due?: string;
  day?: string;
  proposal?: Pick<Member, "role" | "company">;
  updatedAt?: Date | null;
};
type BatchOptions = {
  start: boolean;
  apply: boolean;
  fetchProfile?: typeof lookup;
  now?: () => Date;
};

export function pendingMembers<T extends LinkedMember>(roster: T[], checks: QueueEntry[], month: string) {
  const last = new Map(checks.map(check => [String(check._id), check.day]));
  const checked = (member: T) => last.get(String(member._id)) ?? "";
  return roster
    .flatMap(member => {
      const slug = profileSlug(member.linkedInUrl);
      return slug && checked(member) < month ? [{ ...member, slug }] : [];
    })
    .sort((a, b) => checked(a).localeCompare(checked(b)) || String(b._id).localeCompare(String(a._id)));
}

export async function runMemberBatch({ start, apply, fetchProfile = lookup, now = () => new Date() }: BatchOptions) {
  const day = now().toISOString().slice(0, 10);
  const month = day.slice(0, 7);
  const tomorrow = new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10);
  const queue = Members.db.collection<QueueEntry>("member_work");
  const stats = { checked: 0, review: 0, proposed: 0, updated: 0 };

  // Only the monthly trigger can open a queue. Claim the day before any network calls.
  if (start) {
    await queue.updateOne({ _id: month }, { $setOnInsert: { due: day } }, { upsert: true });
  }
  const batch = await queue.updateOne({ _id: month, due: { $lte: day } }, { $set: { due: tomorrow } });
  if (!batch.modifiedCount) return stats;

  const roster = await Members.find({ linkedInUrl: { $gt: "" } }, "linkedInUrl company role updatedAt")
    .lean<Pick<Member, "_id" | "linkedInUrl" | "company" | "role" | "updatedAt">[]>();
  const history = await queue.find({ _id: { $in: roster.map(member => member._id) } }, { projection: { day: 1 } }).toArray();
  const pending = pendingMembers(roster, history, month);
  for (const member of pending.slice(0, LIMIT)) {
    if (now().toISOString().slice(0, 10) !== day) break;
    const key = { _id: member._id };
    // The day is already exclusive. Record even a failed attempt before using a free slot.
    await queue.updateOne(key, { $set: { day }, $unset: { proposal: 1 } }, { upsert: true });
    stats.checked++;

    const profile = await fetchProfile(member.slug);
    const change = profile && previewWork(member, profile);
    if (!change || "review" in change) {
      stats.review++;
      continue;
    }
    if (change.company === member.company && change.role === member.role) continue;
    stats.proposed++;
    if (!apply) {
      await queue.updateOne({ ...key, day }, { $set: { proposal: change, updatedAt: member.updatedAt ?? null } });
      continue;
    }

    // A member edited while the lookup was running needs a fresh comparison.
    const saved = await Members.updateOne(
      {
        ...key, linkedInUrl: member.linkedInUrl, role: member.role,
        company: member.company ?? null, updatedAt: member.updatedAt ?? null,
      },
      { $set: change },
      { runValidators: true },
    );
    if (saved.modifiedCount) stats.updated++;
    else stats.review++;
  }

  if (stats.checked === pending.length) {
    await queue.updateOne({ _id: month, due: tomorrow }, { $unset: { due: 1 } });
  }
  return stats;
}
