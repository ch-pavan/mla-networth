import type { MemberLinks } from "./profile-url";
import { HOUSE_SEGMENTS, loadState, statesFor } from "./profiles";

const AFFIDAVIT = /myneta\.info\/([^/]+)\/candidate\.php\?candidate_id=(\d+)/i;

async function collect(): Promise<Map<string, MemberLinks>> {
  const elections = new Map<string, MemberLinks>();
  await Promise.all(HOUSE_SEGMENTS.flatMap((house) => statesFor(house).map(async ({ slug }) => {
    const file = await loadState(house, slug);
    for (const person of file?.people ?? []) {
      person.history.forEach(([, , sourceUrl], index) => {
        const [, folder, id] = AFFIDAVIT.exec(sourceUrl) ?? [];
        if (!folder) return;
        const key = folder.toLowerCase();
        const links = elections.get(key) ?? {};
        links[id] = { path: `/${house}/${slug}/${person.slug}`, latest: index === person.history.length - 1 };
        elections.set(key, links);
      });
    }
  })));
  return elections;
}

let collected: Promise<Map<string, MemberLinks>> | undefined;

export async function memberLinksFor(electionFolder: string): Promise<MemberLinks> {
  collected ??= collect();
  return (await collected).get(electionFolder.toLowerCase()) ?? {};
}
