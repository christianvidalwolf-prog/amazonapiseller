import { fetchStock, stockKey } from "../frontend/lib/fbaLive";
import { writeSnapshot } from "../frontend/lib/snapshots";
async function run() {
  const inv = await fetchStock();
  if (process.argv.includes("--publish")) await writeSnapshot(stockKey, inv);
  console.log(inv.at, inv.items.length, "filas Amazon ES");
}
run().catch((error) => {
  console.error(
    error.statusCode ?? error.name,
    new Date().toISOString(),
    "Fallo al actualizar SP-API",
  );
  process.exitCode = 1;
});
