import { type NextRequest, NextResponse } from "next/server";
import { readAttachment } from "@/lib/customer-service/gmail";
import { fail, withUser } from "@/lib/customer-service/users";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Anything else is downloaded, never opened by the browser.
const INLINE = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);

const CHUNK_BYTES = 256 * 1024;

/** Vercel rejects whole bodies over 4.5 MB, and customers send bigger photos. Streams have no such limit. */
function stream(data: Buffer): ReadableStream<Uint8Array> {
  let offset = 0;
  return new ReadableStream({
    pull(controller) {
      if (offset >= data.length) return controller.close();
      controller.enqueue(new Uint8Array(data.subarray(offset, offset + CHUNK_BYTES)));
      offset += CHUNK_BYTES;
    },
  });
}

export async function GET(req: NextRequest, { params }: { params: { messageId: string; partId: string } }) {
  return withUser(req, async () => {
    const file = await readAttachment(params.messageId, params.partId);
    if (!file) return fail(404, "No encuentro ese adjunto.");
    const inline = INLINE.has(file.meta.mimeType);
    return new NextResponse(stream(file.data), {
      headers: {
        "Content-Type": inline ? file.meta.mimeType : "application/octet-stream",
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.meta.name)}`,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Cache-Control": "private, no-store",
      },
    });
  });
}
