import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { GET, POST } from "../app/api/sync/trigger/route";
import { pickActiveRun } from "../lib/githubSync";

const realFetch = globalThis.fetch;
const run = (event: string, status: string) => ({ event, status, created_at: "2026-12-26T10:00:00Z", html_url: "https://github.com/x" });

function mockGithub(runs: unknown[], listStatus = 200) {
  const calls: string[] = [];
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? "GET"} ${String(url).split("/").at(-1)}`);
    return init?.method === "POST"
      ? new Response(null, { status: 204 })
      : new Response(JSON.stringify({ workflow_runs: runs }), { status: listStatus });
  }) as typeof fetch;
  return calls;
}

afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.GITHUB_SYNC_TOKEN;
});

test("push and finished runs do not count as a full refresh", () => {
  assert.equal(pickActiveRun([run("push", "in_progress"), run("schedule", "completed")]), null);
  assert.equal(pickActiveRun([run("workflow_dispatch", "queued"), run("schedule", "in_progress")])?.status, "running");
});

test("without a token nothing is sent to GitHub", async () => {
  const calls = mockGithub([]);
  assert.deepEqual(await (await GET()).json(), { configured: false, run: null });
  assert.equal((await POST()).status, 503);
  assert.deepEqual(calls, []);
});

test("starts a run, but never a second one", async () => {
  process.env.GITHUB_SYNC_TOKEN = "t";
  let calls = mockGithub([run("push", "in_progress")]);
  assert.equal((await POST()).status, 202);
  assert.equal(calls.at(-1), "POST dispatches");
  calls = mockGithub([run("schedule", "in_progress")]);
  assert.equal((await POST()).status, 409);
  assert.equal(calls.length, 1);
});

test("an expired token is a readable error", async () => {
  process.env.GITHUB_SYNC_TOKEN = "t";
  mockGithub([], 401);
  const res = await POST();
  assert.equal(res.status, 502);
  assert.match((await res.json()).message, /caducado/);
});
