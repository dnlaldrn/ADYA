import {
  validateManifest,
  validateAssessment,
} from "../../shared/hazard-contract.mjs";
async function request(url, options) {
  const response = await fetch(url, { cache: "no-store", ...options });
  const body = await response.json();
  if (!response.ok) {
    const error = new Error("Hazard service unavailable");
    error.code = body.error?.code ?? "service_unavailable";
    error.retryable = body.error?.retryable !== false;
    throw error;
  }
  return body;
}
export async function fetchCurrentRelease({ signal } = {}) {
  return validateManifest(
    await request("/api/hazard-releases/current", { signal }),
  );
}
export async function fetchAssessment(point, releaseId, { signal } = {}) {
  return validateAssessment(
    await request("/api/assessments", {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...point, releaseId }),
    }),
  );
}
