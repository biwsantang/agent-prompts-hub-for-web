import { createClientToken, type ClientScope } from "../src/lib/tokens";
import { getPool } from "../src/lib/db";
const [name, scopeString, expiry, importPrefix] = process.argv.slice(2);
if (!name || !scopeString || !expiry)
  throw new Error(
    "Usage: pnpm exec tsx scripts/create-token.ts <name> <comma-separated scopes> <expiry ISO date>",
  );
try {
  const result = await createClientToken(
    name,
    scopeString.split(",") as ClientScope[],
    new Date(expiry),
    importPrefix,
  );
  console.log(`Token ID: ${result.id}\nToken (shown once): ${result.token}`);
} finally {
  await getPool().end();
}
