import { report } from "@/lib/replenishment";
export const maxDuration = 180;
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const scheme =
    process.env.NODE_ENV === "production"
      ? "https:"
      : new URL(req.url).protocol;
  if (!origin || origin !== scheme + "//" + req.headers.get("host"))
    return new Response(null, { status: 403 });
  try {
    return Response.json(
      await report(!new URL(req.url).searchParams.has("auto")),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return Response.json({ error: "Informe no disponible" }, { status: 503 });
  }
}
