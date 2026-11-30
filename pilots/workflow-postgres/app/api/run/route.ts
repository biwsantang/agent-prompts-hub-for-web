import { start } from "workflow/api";
import { probe } from "../../../workflows/probe";
export async function POST() {
  const run = await start(probe, ["compatibility-pilot"]);
  return Response.json({ runId: run.runId });
}
