import { report } from "@/lib/replenishment";
import Report from "./Report";
export const dynamic = "force-dynamic";
export const maxDuration = 180;
export default async function Replenishment() {
  const data = await report().catch(() => null);
  if (!data)
    return (
      <main className="p-8">
        Informe no disponible.{" "}
        <a className="underline" href="/dashboard/replenishment">
          Reintentar
        </a>
      </main>
    );
  return <Report initial={data} />;
}
