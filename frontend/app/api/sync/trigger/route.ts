import { NextResponse } from "next/server";
import { getActiveRun, githubToken, startSync } from "@/lib/githubSync";

export const dynamic = "force-dynamic";

const NOT_CONFIGURED = "Falta la clave de GitHub (GITHUB_SYNC_TOKEN) en Vercel.";

const failure = (error: unknown) =>
  NextResponse.json({ message: error instanceof Error ? error.message : "No se pudo contactar con GitHub." }, { status: 502 });

/** Whether the button can be used and the full refresh in progress, if any. */
export async function GET() {
  const token = githubToken();
  if (!token) return NextResponse.json({ configured: false, run: null });
  try {
    return NextResponse.json({ configured: true, run: await getActiveRun(token) });
  } catch (error) {
    return failure(error);
  }
}

export async function POST() {
  const token = githubToken();
  if (!token) return NextResponse.json({ message: NOT_CONFIGURED }, { status: 503 });
  try {
    const run = await getActiveRun(token);
    if (run) return NextResponse.json({ message: "Ya hay una actualización completa en marcha.", run }, { status: 409 });
    await startSync(token);
    return NextResponse.json({ message: "Actualización solicitada." }, { status: 202 });
  } catch (error) {
    return failure(error);
  }
}
