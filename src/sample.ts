// The starter projects (seed/example.json), built into the program so the desktop setup page can add them.
import exampleJson from "../seed/example.json" with { type: "file" };
import mySiteMd from "../seed/example/my-site.md" with { type: "file" };
import { importSeedData } from "./seed";

const handoffs: Record<string, string> = { "example/my-site.md": mySiteMd };

export async function importSample() {
  const seed = JSON.parse(await Bun.file(exampleJson).text());
  const texts: Record<string, string> = {};
  for (const [k, f] of Object.entries(handoffs)) texts[k] = await Bun.file(f).text();
  return importSeedData(seed, (name) => texts[name] ?? null);
}
