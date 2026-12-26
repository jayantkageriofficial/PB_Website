import assert from "node:assert/strict";
import test from "node:test";
import { lookup, previewWork } from "../lib/server/memberWork.ts";
import { pendingMembers } from "../lib/server/memberWorkBatch.ts";

const member = { name: "Sample Member", linkedInUrl: "https://in.linkedin.com/in/sample/?trk=abc" };
const job = { title: "SDE 2", company: "Microsoft Corporation", startDate: "2025-06", endDate: null };
const profile = {
  name: member.name,
  linkedinUrl: "https://www.linkedin.com/in/sample",
  title: job.title,
  company: job.company,
  experience: [job],
};

test("standardizes current work while preserving level and internship status", () => {
  for (const [title, role] of [
    ["SDE 2", "Software Engineer II"],
    ["Software Enginner 2", "Software Engineer II"],
    ["Software Developer", "Software Engineer"],
    ["Software Engineering", "Software Engineer"],
    ["security engineer", "Security Engineer"],
    ["SWE Intern", "Software Engineer Intern"],
    ["Sr. Software Engineer", "Senior Software Engineer"],
  ]) {
    const data = { ...profile, title, experience: [{ ...job, title }] };
    assert.deepEqual(previewWork(member, data), { role, company: "Microsoft" });
  }
});

test("matches by LinkedIn URL even when names differ or are missing", () => {
  const work = { role: "Software Engineer II", company: "Microsoft" };
  const renamed = { ...member, name: "Sample Member R" };
  const unnamed = { ...profile, name: null };
  assert.deepEqual(previewWork(renamed, profile), work);
  assert.deepEqual(previewWork({ linkedInUrl: member.linkedInUrl }, unnamed), work);
  for (const linkedinUrl of [null, "https://www.linkedin.com/in/other"]) {
    assert.equal(previewWork(member, { ...profile, linkedinUrl }).review, "Missing or mismatched LinkedIn URL");
  }
});

test("holds ambiguous, past or conflicting positions for review", () => {
  for (const change of [
    { title: null },
    { company: "Another employer" },
    { company: "Stealth Startup", experience: [{ ...job, company: "Stealth Startup" }] },
    { experience: [{ ...job, endDate: "2025-12" }] },
    { experience: [{ ...job, startDate: "2999-01" }] },
    { experience: [job, { ...job, company: "Second employer" }] },
    { title: "Student", experience: [{ ...job, title: "Student" }] },
  ]) {
    assert.ok(previewWork(member, { ...profile, ...change }).review);
  }
});

test("flags shortened employer names before replacing an existing company", () => {
  const details = { ...profile, company: "Clipboard", experience: [{ ...job, company: "Clipboard" }] };
  assert.ok(previewWork({ ...member, company: "ClipboardHealth" }, details).review);
});

test("ignores only Point Blank positions and checks the external job as a pair", () => {
  for (const company of ["PointBlank", "POINT BLANK", "Point Blank Club", "Point-Blank", "Point Blank, DSCE"]) {
    const club = { ...job, title: "Member", company };
    const withClub = { ...profile, ...club, experience: [club, job] };
    assert.deepEqual(previewWork(member, withClub), { role: "Software Engineer II", company: "Microsoft" });
    assert.ok(previewWork(member, { ...withClub, experience: [club] }).review);
    assert.ok(previewWork(member, { ...withClub, experience: [club, job, job] }).review);
    assert.ok(previewWork(member, { ...withClub, experience: [club, { ...job, company: "" }] }).review);
  }
});

test("standardizes an external internship alongside a club membership", () => {
  const intern = { ...job, title: "Backend & API Intern", company: "New Company" };
  const club = { ...job, title: "Coordinator", company: "Point Blank" };
  const details = { ...profile, ...intern, experience: [intern, club] };
  assert.deepEqual(previewWork(member, details), { role: "Backend Engineering Intern", company: "New Company" });
});

test("uses only the free LinkedIn endpoint and stops on blocked requests", async t => {
  const original = process.env.MONID_API_TOKEN;
  process.env.MONID_API_TOKEN = "test-token";
  t.after(() => {
    if (original === undefined) delete process.env.MONID_API_TOKEN;
    else process.env.MONID_API_TOKEN = original;
  });
  const fetch = t.mock.method(globalThis, "fetch", async (url: string, options: { body: string }) => {
    assert.equal(url, "https://api.monid.ai/v1/run");
    const input = JSON.parse(options.body);
    assert.equal(input.maxCost, 0);
    assert.equal(input.endpoint, "/free/linkedin/enrich");
    assert.deepEqual(input.input.body, { url: "https://www.linkedin.com/in/sample/" });
    return Response.json({ status: "BLOCKED" });
  });
  await assert.rejects(lookup("sample"), /BLOCKED/);
  assert.equal(fetch.mock.callCount(), 1);
});

test("rotates 900 profiles across months, prioritizing new links and overdue checks", () => {
  const roster = Array.from({ length: 900 }, (_, i) => ({
    _id: String(i).padStart(3, "0"),
    linkedInUrl: "https://www.linkedin.com/in/member-" + i,
    company: i % 2 ? "" : "Microsoft",
    year: ["first", "second", "third", "fourth", "alumni"][i % 5],
  }));
  const checks: { _id: string; day: string }[] = [];
  for (let day = 1; day <= 28; day++) {
    const batch = pendingMembers(roster, checks, "2027-02").slice(0, 30);
    assert.equal(batch.length, 30);
    checks.push(...batch.map(({ _id }) => ({ _id, day: "2027-02-" + String(day).padStart(2, "0") })));
  }
  assert.equal(new Set(checks.map(row => row._id)).size, 840);
  const extra = { _id: "new", linkedInUrl: "https://www.linkedin.com/in/new" };
  const updated = [...roster, extra, { _id: "invalid", linkedInUrl: "https://example.org/in/invalid" }];
  assert.equal(pendingMembers(updated, checks, "2027-02").length, 61);
  assert.equal(pendingMembers(updated, checks, "2027-02")[0]._id, extra._id);
  const march = pendingMembers(updated, checks, "2027-03");
  assert.equal(march.length, 901);
  assert.ok(march.slice(0, 61).every(row => !checks.some(done => row._id === done._id)));
});
