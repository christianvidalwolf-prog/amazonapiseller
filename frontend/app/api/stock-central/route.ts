export const dynamic = "force-dynamic";

// Only the authenticated app can access these private reports.
export async function GET(req: Request) {
  const name = new URL(req.url).searchParams.get("day") || "latest";
  if (!/^(latest|\d{4}-\d{2}-\d{2})$/.test(name))
    return new Response(null, { status: 400 });
  const base = process.env.SUPABASE_URL?.trim()
    .replace(/\/+$/, "")
    .replace(/^(?!https?:\/\/)/, "https://");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!base || !key) return new Response(null, { status: 503 });
  const response = await fetch(
    base + "/storage/v1/object/stock-central/" + name + ".json.gz",
    {
      headers: { apikey: key, Authorization: "Bearer " + key },
      cache: "no-store",
    },
  );
  if (!response.ok) return new Response(null, { status: 503 });
  return new Response(response.body, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Cache-Control": "private, no-store",
    },
  });
}
