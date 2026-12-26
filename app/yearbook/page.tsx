import { buildMetadata } from "@/lib/seo/metadata";
import Yearbook from "@/components/yearbook/Yearbook";

export const metadata = buildMetadata({
  path: "/yearbook",
  title: "Yearbook 2026",
  description: "Read or download Point Blank’s 2026 yearbook, with talks, hackathons, open source projects and photos from the graduating class.",
});

export default function YearbookPage() {
  return <Yearbook />;
}
