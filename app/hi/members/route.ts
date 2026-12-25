import type { HindiMember } from "../../components/HindiSearch";
import { HINDI_STATES, hindiName, hindiSeat } from "../../../lib/hindi";
import { HOUSE_SEGMENTS, loadState } from "../../../lib/profiles";

export const dynamic = "force-static";

export async function GET() {
  const members: HindiMember[] = [];
  for (const house of HOUSE_SEGMENTS) {
    for (const [slug, state] of Object.entries(HINDI_STATES)) {
      for (const person of (await loadState(house, slug))?.people ?? []) {
        members.push([`${house}/${slug}/${person.slug}`, hindiName(person.name), person.name, person.constituency ? `${hindiSeat(person.constituency)}, ${state}` : state]);
      }
    }
  }
  return Response.json(members);
}
