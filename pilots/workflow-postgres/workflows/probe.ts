import { sleep } from "workflow";
export async function probe(label: string) {
  "use workflow";
  const first = await record(label);
  await sleep("20s");
  return await record(`${first}-resumed`);
}
async function record(label: string) {
  "use step";
  return label;
}
