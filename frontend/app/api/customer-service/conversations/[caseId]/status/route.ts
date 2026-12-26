import { type NextRequest, NextResponse } from "next/server";
import { logEvent } from "@/lib/customer-service/db";
import { markCase } from "@/lib/customer-service/inbox";
import { fail, withUser } from "@/lib/customer-service/users";

const CASE_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export async function PUT(req: NextRequest, { params }: { params: { caseId: string } }) {
  return withUser(req, async (user) => {
    const { status } = ((await req.json().catch(() => null)) ?? {}) as { status?: string };
    if (!CASE_ID.test(params.caseId) || (status !== "open" && status !== "done")) return fail(400, "Estado no válido.");
    await markCase(params.caseId, status, user.id);
    await logEvent({ user, action: status === "done" ? "case_done" : "case_reopened", caseId: params.caseId });
    return NextResponse.json({ status });
  });
}
