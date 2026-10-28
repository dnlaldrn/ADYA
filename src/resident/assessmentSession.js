import {
  validateManifest,
  validateAssessment,
  validateRequest,
  flatScenarios,
  packageKey,
} from "../../shared/hazard-contract.mjs";
export function createAssessmentSession({ api, onChange }) {
  let identity = 0,
    controller,
    disposed = false;
  let state = {
    requestId: 0,
    point: null,
    release: null,
    phase: "idle",
    assessment: null,
    error: null,
  };
  function emit(next) {
    state = next;
    if (!disposed) onChange(state);
  }
  function invalidate() {
    identity++;
    controller?.abort();
  }
  async function run(point, refresh, retain) {
    invalidate();
    const requestId = identity;
    controller = new AbortController();
    const previous = retain
      ? state
      : { ...state, release: null, assessment: null };
    let release = refresh ? null : previous.release;
    emit({
      ...previous,
      requestId,
      point,
      phase: release ? "loading_assessment" : "loading_release",
      error: null,
    });
    try {
      if (!release)
        release = validateManifest(
          await api.fetchCurrentRelease({ signal: controller.signal }),
        );
      if (requestId !== identity || disposed) return;
      validateRequest({ ...point, releaseId: release.releaseId });
      emit({
        ...state,
        release: previous.assessment && refresh ? previous.release : release,
        phase: "loading_assessment",
      });
      const assessment = validateAssessment(
        await api.fetchAssessment(point, release.releaseId, {
          signal: controller.signal,
        }),
      );
      if (requestId !== identity || disposed) return;
      if (
        assessment.releaseId !== release.releaseId ||
        assessment.point.latitude !== point.latitude ||
        assessment.point.longitude !== point.longitude
      )
        throw new Error("Assessment context mismatch");
      for (const result of flatScenarios(assessment.hazards)) {
        const pkg = flatScenarios(release.hazards).find(
          (hazard) => packageKey(hazard) === packageKey(result),
        );
        if (
          !pkg ||
          result.datasetId !== pkg.datasetId ||
          result.datasetVersion !== pkg.datasetVersion ||
          JSON.stringify(result.scenario) !== JSON.stringify(pkg.scenario)
        )
          throw new Error("Hazard dataset context mismatch");
        if (
          result.state === "available" &&
          !pkg.sourceRecords.some(
            (record) =>
              record.classMapping.some(
                (mapping) => mapping.displayClass === result.classification,
              ) ||
              record.rules.noIntersectionClass?.classification ===
                result.classification,
          )
        )
          throw new Error("Unsupported displayed class");
        for (const candidate of result.sourceClassifications)
          if (
            !pkg.sourceRecords.some(
              (record) =>
                record.componentId === candidate.componentId &&
                record.datasetId === candidate.datasetId &&
                record.datasetVersion === candidate.datasetVersion &&
                record.subtype === candidate.subtype &&
                JSON.stringify(record.source) ===
                  JSON.stringify(candidate.source),
            )
          )
            throw new Error("Contributing source context mismatch");
      }
      emit({
        requestId,
        point,
        release,
        phase: "ready",
        assessment,
        error: null,
      });
    } catch (error) {
      if (requestId !== identity || disposed || error.name === "AbortError")
        return;
      emit({
        ...state,
        phase: previous.assessment ? "ready" : "error",
        release: previous.assessment ? previous.release : state.release,
        assessment: previous.assessment,
        error: {
          code: error.code ?? "assessment_unavailable",
          retryable: error.retryable !== false,
        },
      });
    }
  }
  return {
    select: (point) => run(point, false, false),
    retry: () =>
      state.point ? run(state.point, false, true) : Promise.resolve(),
    refresh: () =>
      state.point ? run(state.point, true, true) : Promise.resolve(),
    reset() {
      invalidate();
      emit({
        requestId: identity,
        point: null,
        release: null,
        phase: "idle",
        assessment: null,
        error: null,
      });
    },
    dispose() {
      invalidate();
      disposed = true;
      state = {
        requestId: identity,
        point: null,
        release: null,
        phase: "idle",
        assessment: null,
        error: null,
      };
    },
  };
}
