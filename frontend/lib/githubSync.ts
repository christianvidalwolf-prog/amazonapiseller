// Server-side only: starts and reads the "Sync Amazon data → Supabase" workflow through the GitHub API.
export const SYNC_REPO = "christianvidalwolf-prog/amazonapiseller";
export const SYNC_WORKFLOW = "sync-snapshots.yml";

const API = `https://api.github.com/repos/${SYNC_REPO}/actions/workflows/${SYNC_WORKFLOW}`;
const TIMEOUT_MS = 15_000;

export type SyncRun = { status: "running" | "waiting"; startedAt: string; url: string };

interface GithubRun {
  status: string;
  event: string;
  created_at: string;
  run_started_at?: string;
  html_url: string;
}

export const githubToken = (): string => (process.env.GITHUB_SYNC_TOKEN ?? "").trim();

function headers(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "sync-panel",
  };
}

async function assertOk(res: Response): Promise<void> {
  if (res.ok) return;
  if (res.status === 401) throw new Error("La clave de GitHub no es válida o ha caducado.");
  if (res.status === 403 || res.status === 404) throw new Error("La clave de GitHub no tiene permiso sobre las Actions del repositorio.");
  throw new Error(`GitHub respondió ${res.status}.`);
}

/** Full refresh (nightly or manual) that has not finished. Runs caused by a code push only republish part of the data. */
export function pickActiveRun(runs: GithubRun[]): SyncRun | null {
  const active = runs.filter((run) => run.event !== "push" && run.status !== "completed");
  const run = active.find((candidate) => candidate.status === "in_progress") ?? active[0];
  if (!run) return null;
  return {
    status: run.status === "in_progress" ? "running" : "waiting",
    startedAt: run.run_started_at ?? run.created_at,
    url: run.html_url,
  };
}

export async function getActiveRun(token: string): Promise<SyncRun | null> {
  const res = await fetch(`${API}/runs?per_page=20`, {
    headers: headers(token),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  await assertOk(res);
  const body = (await res.json()) as { workflow_runs?: GithubRun[] };
  return pickActiveRun(body.workflow_runs ?? []);
}

export async function startSync(token: string): Promise<void> {
  const res = await fetch(`${API}/dispatches`, {
    method: "POST",
    headers: { ...headers(token), "Content-Type": "application/json" },
    body: JSON.stringify({ ref: "main" }),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  await assertOk(res);
}
