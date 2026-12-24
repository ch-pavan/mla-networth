import candidateIndex from "../../../public/data/candidates/index.json";
import { memberLinksFor } from "../../../lib/member-links";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return candidateIndex.states.flatMap((state) => state.elections.map((election) => ({ file: `${election.electionFolder.toLowerCase()}.json` })));
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  return Response.json(await memberLinksFor(file.replace(/\.json$/, "")));
}
