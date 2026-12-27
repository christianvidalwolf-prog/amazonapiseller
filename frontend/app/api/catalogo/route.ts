import { gzipSync, gunzipSync } from "node:zlib";
import {
  createHash,
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from "node:crypto";
import { writeSnapshot } from "@/lib/snapshots";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const history = "Histórico de beneficio";
const prefix = "product-classification:v1:";
type Catalog = {
  items: Record<string, string[]>;
  events: [string, string, string, number, number, number | null][];
};
type Order = {
  currency: string;
  orderStatus: string;
  salesChannel: string;
  purchaseDate: string;
  items: {
    sku: string;
    name: string;
    asin: string;
    quantity: number;
    itemPrice: number;
    shippingPrice: number;
  }[];
};

async function get(path: string) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!.trim();
  const url = process.env
    .SUPABASE_URL!.trim()
    .replace(/\/+$/, "")
    .replace(/^(?!https?:\/\/)/, "https://");
  const res = await fetch(url + path, {
    cache: "no-store",
    headers: { apikey: key, Authorization: "Bearer " + key },
  });
  if (!res.ok) throw Error("Supabase " + res.status);
  return res;
}
async function privateFile(name: string) {
  return Buffer.from(
    await (
      await get("/storage/v1/object/product-intelligence/" + name)
    ).arrayBuffer(),
  );
}
// Keep manual decisions separate from the seed and protect their contents in the shared snapshots table.
async function applyEdits(items: Catalog["items"], secret: Buffer) {
  for (let offset = 0; ; offset += 500) {
    const rows: { key: string; data: string }[] = await (
      await get(
        "/rest/v1/snapshots?select=key,data&key=like." +
          prefix +
          "*&order=key&limit=500&offset=" +
          offset,
      )
    ).json();
    for (const row of rows) {
      const bytes = Buffer.from(row.data, "base64");
      const cipher = createDecipheriv(
        "aes-256-gcm",
        secret,
        bytes.subarray(0, 12),
      );
      cipher.setAAD(Buffer.from(row.key));
      cipher.setAuthTag(bytes.subarray(12, 28));
      const [sku, family, sub, supplier] = JSON.parse(
        Buffer.concat([
          cipher.update(bytes.subarray(28)),
          cipher.final(),
        ]).toString(),
      );
      if (Object.hasOwn(items, sku)) {
        const r = items[sku];
        if (r[0] !== family || r[1] !== sub) r[5] = "Manual";
        if (r[2] !== supplier) r[4] = "Manual";
        r.splice(0, 3, family, sub, supplier);
      }
    }
    if (rows.length < 500) break;
  }
}
async function loadSales(c: Catalog) {
  const months: { key: string }[] = await (
    await get(
      "/rest/v1/snapshots?select=key&key=like.sales:details:*&order=key",
    )
  ).json();
  const available = new Set<string>();
  const fresh: Catalog["events"] = [];
  for (const { key } of months) {
    const month = key.slice("sales:details:".length);
    if (!/^\d{4}-\d{2}$/.test(month)) continue;
    const [row] = await (
      await get("/rest/v1/snapshots?select=orders:data->orders&key=eq." + key)
    ).json();
    const orders: Order[] = row?.orders;
    if (!orders?.length) continue;
    available.add(month);
    for (const o of orders) {
      if (
        o.orderStatus !== "Shipped" ||
        o.currency !== "EUR" ||
        o.salesChannel.startsWith("Non-Amazon") ||
        !o.purchaseDate.startsWith(month)
      )
        continue;
      for (const line of o.items) {
        const sku = line.sku || "(sin SKU)";
        if (!Object.hasOwn(c.items, sku)) {
          const alt = sku.endsWith("FBA") ? sku.slice(0, -3) : sku + "FBA";
          const other = c.items[alt];
          const match = other && line.asin && other[7] === line.asin;
          c.items[sku] = [
            ...(match ? other.slice(0, 3) : Array(3).fill("Pendiente")),
            "Sin ficha",
            match ? "SKU + ASIN" : "Pendiente",
            match ? "SKU + ASIN" : "Revisar",
            line.name || "",
            line.asin || "",
          ];
        }
        fresh.push([
          sku,
          o.purchaseDate.slice(0, 10),
          o.salesChannel,
          line.quantity,
          Math.round(line.itemPrice * 100) +
            Math.round((line.shippingPrice || 0) * 100),
          null,
        ]);
      }
    }
  }
  c.events = c.events
    .filter((e) => e[2] === history || !available.has(e[1].slice(0, 7)))
    .concat(fresh);
}
export async function GET() {
  try {
    const [base, secret] = await Promise.all([
      privateFile("base.json.gz"),
      privateFile("edits.key"),
    ]);
    const c: Catalog = JSON.parse(gunzipSync(base).toString());
    await loadSales(c);
    await applyEdits(c.items, secret);
    const bytes = gzipSync(JSON.stringify(c));
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error(
      "catalogo GET",
      error instanceof Error ? error.name : "error",
    );
    return new Response(null, { status: 503 });
  }
}
export async function POST(req: Request) {
  if (
    req.headers.get("content-type") !== "application/json" ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return new Response(null, { status: 403 });
  const body = await req.json().catch(() => null);
  const fields = [body?.sku, body?.familia, body?.subfamilia, body?.proveedor];
  if (fields.some((v) => typeof v !== "string" || !v.trim() || v.length > 250))
    return new Response(null, { status: 400 });
  const key = prefix + createHash("sha256").update(fields[0]).digest("hex");
  const iv = randomBytes(12);
  const cipher = createCipheriv(
    "aes-256-gcm",
    await privateFile("edits.key"),
    iv,
  );
  cipher.setAAD(Buffer.from(key));
  const content = Buffer.concat([
    cipher.update(JSON.stringify(fields)),
    cipher.final(),
  ]);
  await writeSnapshot(
    key,
    Buffer.concat([iv, cipher.getAuthTag(), content]).toString("base64"),
  );
  return new Response(null, { status: 204 });
}
