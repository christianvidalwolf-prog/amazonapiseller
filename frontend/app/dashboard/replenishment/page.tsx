import { readSnapshot } from "@/lib/snapshots";
import Report, { type Snapshot } from "./Report";

export const dynamic = "force-dynamic";

export default async function Replenishment() {
  const snapshot = await readSnapshot("replenishment:v1").catch(() => null);
  const data = snapshot?.data as Snapshot | undefined;
  if (!data?.products?.length || !Date.parse(data.asOf)) {
    return (
      <main className="p-8">
        Informe de reposición no disponible.{" "}
        <a className="underline" href="/dashboard/replenishment">
          Reintentar
        </a>
      </main>
    );
  }
  return (
    <Report
      {...data}
      stale={Date.now() - Date.parse(data.asOf) > 30 * 3600000}
    />
  );
}
