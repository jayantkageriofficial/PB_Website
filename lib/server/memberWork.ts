import { PLACEMENT_COMPANIES } from "../placements-data.ts";
import type { Members } from "../db/models/members.ts";

type Position = {
  title?: string | null;
  company?: string | null;
  startDate?: string | null;
  endDate?: string | null;
};

type Profile = Pick<Position, "title" | "company"> & {
  linkedinUrl?: string | null;
  experience?: Position[] | null;
};

// cspell:ignore Enginner
const titles: [RegExp, string][] = [
  [/^(SDE|SWE|Software Engineer|Software Engineering|Software Developer|Software Development Engineer)$/i, "Software Engineer"],
  [/^(SDE|SWE|Software Engineer)[ -]?(I|1)$/i, "Software Engineer I"],
  [/^(SDE|SWE|Software Engineer|Software Enginner)[ -]?(II|2)$/i, "Software Engineer II"],
  [/^(SDE|SWE|Software Engineer)[ -]?(III|3)$/i, "Software Engineer III"],
  [/^(Senior|Sr\.?) (SDE|SWE|Software Engineer|Software Developer)$/i, "Senior Software Engineer"],
  [/^(SDE|SWE|Software Engineer|Software Engineering|Software Development Engineer) Intern$/i, "Software Engineer Intern"],
  [/^Backend (& API |Developer |Engineer )?Intern$/i, "Backend Engineering Intern"],
  [/^(ML|Machine Learning) Engineer$/i, "Machine Learning Engineer"],
  [/^DevOps Engineer$/i, "DevOps Engineer"],
  [/^Android (Engineer|Developer)$/i, "Android Engineer"],
  [/^Security Engineer$/i, "Security Engineer"],
  [/^Data Engineer$/i, "Data Engineer"],
  [/^Full[ -]?Stack (Developer|Engineer)$/i, "Full-Stack Engineer"],
];

const companies = new Map(PLACEMENT_COMPANIES.map(({ name }) => [name.toLowerCase(), name]));
companies.set("StoneX Group Inc.".toLowerCase(), "StoneX");
companies.set("google llc", "Google");
companies.set("microsoft corporation", "Microsoft");

function isPointBlank(company: Position["company"]) {
  return /^(?:point[\s-]*blank\b|pb$)/i.test(clean(company));
}

function clean(value: unknown) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

export function profileSlug(url?: string | null) {
  return clean(url).match(/^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/([\w-]+)\/?(?:[?#].*)?$/i)?.[1].toLowerCase();
}

export function previewWork(member: Pick<Members, "linkedInUrl" | "company">, profile: Profile) {
  const slug = profileSlug(member.linkedInUrl);
  if (!slug || slug !== profileSlug(profile?.linkedinUrl)) {
    return { review: "Missing or mismatched LinkedIn URL" };
  }

  const employer = clean(profile.company);
  if (!clean(profile.title) || !employer || !Array.isArray(profile.experience)) {
    return { review: "Missing current title or company" };
  }
  const active = profile.experience.filter(job => job?.endDate === null && !isPointBlank(job.company));
  if (active.length !== 1) return { review: "Expected one current position" };
  const job = active[0];
  if (job.startDate && !(Date.parse(job.startDate) <= Date.now())) {
    return { review: "Unclear start date or future position" };
  }
  const title = clean(job.title);
  const company = clean(job.company);
  if (!title || !company || /^(?:n\/?a|none|null|unknown|-+|not applicable|stealth(?: startup| mode)?|confidential)$/i.test(company)) {
    return { review: "Missing current title or company" };
  }
  if (!isPointBlank(employer) && (clean(profile.title) !== title || employer !== company)) {
    return { review: "Current position disagrees with work history" };
  }

  const role = titles.find(([pattern]) => pattern.test(title))?.[1];
  if (!role) return { review: "Unrecognized title" };
  const normalized = companies.get(company.toLowerCase()) ?? company;
  const current = clean(member.company);
  if (!companies.has(current.toLowerCase()) && current.length > normalized.length &&
      current.toLowerCase().startsWith(normalized.toLowerCase())) {
    return { review: "Shortened employer name" };
  }
  return { role, company: normalized };
}

export async function lookup(slug: string): Promise<Profile | null> {
  const token = process.env.MONID_API_TOKEN?.trim();
  if (!token) throw new Error("Missing Monid configuration");
  const response = await fetch("https://api.monid.ai/v1/run", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      provider: "sft",
      endpoint: "/free/linkedin/enrich",
      maxCost: 0,
      input: { body: { url: `https://www.linkedin.com/in/${slug}/` } },
    }),
    signal: AbortSignal.timeout(45000),
  });
  if (response.status === 404) return null;
  if (response.status === 429) throw new Error("Monid free quota exhausted");
  if (!response.ok) throw new Error(`Monid lookup failed (HTTP ${response.status})`);
  const run = await response.json();
  if (run.status !== "COMPLETED") throw new Error(`Monid run status: ${run.status}`);
  return run.output;
}
