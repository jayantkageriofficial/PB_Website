// Read this month's saved proposals with Node 24: node scripts/preview-member-work.ts
import mongoose from "mongoose";
import connectDB from "../lib/db/connection.ts";
import Members from "../lib/db/models/members.ts";

const month = new Date().toISOString().slice(0, 7);
try {
  await connectDB();
  const proposals = Members.db.collection("member_work").find({
    day: { $gte: month },
    proposal: { $exists: true },
  });
  for await (const { _id, day, updatedAt, proposal } of proposals) {
    const member = await Members.findOne({ _id, updatedAt }, "name role company").lean();
    if (!member) continue;
    console.log(JSON.stringify({
      day,
      name: member.name,
      previous: { role: member.role, company: member.company },
      proposal,
    }));
  }
} finally {
  await mongoose.disconnect();
}
