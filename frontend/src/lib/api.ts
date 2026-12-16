import type {
  AIStatus,
  AISummary,
  MatchSuggestion,
  Assumptions,
  LineItem,
  MaterialOption,
  Project,
  ProjectResult,
  SavedScenario,
  Scenario,
  ScenarioBreakdown,
  SwapEvaluation,
} from "./types";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    throw new ApiError(
      "The calculation server could not be reached. Check your connection and try again.",
      0,
    );
  }
  if (!res.ok) {
    let detail = `Request failed (${res.status}).`;
    try {
      const body = await res.json();
      if (typeof body.detail === "string") detail = body.detail;
      else if (Array.isArray(body.detail) && body.detail[0]?.msg)
        detail = body.detail[0].msg;
    } catch {
      /* not JSON */
    }
    throw new ApiError(detail, res.status);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const api = {
  upload(file: File): Promise<Project> {
    const form = new FormData();
    form.append("file", file);
    return request("/api/projects", { method: "POST", body: form });
  },
  fromSample: (name: string) =>
    request<Project>(`/api/samples/${encodeURIComponent(name)}/project`, {
      method: "POST",
    }),
  samples: () => request<string[]>("/api/samples"),
  project: (id: string) => request<Project>(`/api/projects/${id}`),
  renameProject: (id: string, name: string) =>
    request<Project>(`/api/projects/${id}`, json("PATCH", { name })),
  deleteProject: (id: string) =>
    request<void>(`/api/projects/${id}`, { method: "DELETE" }),
  materials: () => request<MaterialOption[]>("/api/materials"),
  patchItem: (pid: string, itemId: number, patch: Record<string, unknown>) =>
    request<LineItem>(
      `/api/projects/${pid}/items/${itemId}`,
      json("PATCH", patch),
    ),
  putAssumptions: (pid: string, a: Assumptions) =>
    request<Assumptions>(`/api/projects/${pid}/assumptions`, json("PUT", a)),
  results: (pid: string, baseline = false) =>
    request<ProjectResult>(
      `/api/projects/${pid}/results${baseline ? "?baseline=true" : ""}`,
    ),
  swaps: (pid: string) =>
    request<SwapEvaluation[]>(`/api/projects/${pid}/swaps`),
  scenario: (pid: string) => request<Scenario>(`/api/projects/${pid}/scenario`),
  steps: (pid: string) =>
    request<ScenarioBreakdown>(`/api/projects/${pid}/scenario/steps`),
  savedScenarios: (pid: string) =>
    request<SavedScenario[]>(`/api/projects/${pid}/scenarios`),
  saveScenario: (pid: string, name: string) =>
    request<SavedScenario>(
      `/api/projects/${pid}/scenarios`,
      json("POST", { name }),
    ),
  applySaved: (pid: string, id: number) =>
    request<SavedScenario>(`/api/projects/${pid}/scenarios/${id}/apply`, {
      method: "POST",
    }),
  deleteSaved: (pid: string, id: number) =>
    request<void>(`/api/projects/${pid}/scenarios/${id}`, { method: "DELETE" }),
  applySwap: (pid: string, code: string, itemIds?: number[]) =>
    request<{ applied: number }>(
      `/api/projects/${pid}/swaps`,
      json("POST", { swap_code: code, item_ids: itemIds ?? null }),
    ),
  removeSwap: (pid: string, code: string) =>
    request<{ removed: number }>(`/api/projects/${pid}/swaps/${code}`, {
      method: "DELETE",
    }),
  aiStatus: () => request<AIStatus>("/api/ai/status"),
  aiSuggest: (pid: string) =>
    request<MatchSuggestion[]>(`/api/projects/${pid}/ai/suggest`, {
      method: "POST",
    }),
  aiSummary: (pid: string) =>
    request<AISummary>(`/api/projects/${pid}/ai/summary`, { method: "POST" }),
};
