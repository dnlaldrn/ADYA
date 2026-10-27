import { useEffect, useRef, useState } from "react";
import * as onlineApi from "./hazardApi";
import { createAssessmentSession } from "./assessmentSession";
import { offlineStore } from "../offline/offlineStore";
import { roundPoint } from "../../server/live/forecast.mjs";

// A network failure (not a server answer) falls back to the saved copy for the same rounded area.
const unreachable = (error) =>
  error.name !== "AbortError" &&
  (error.name === "TypeError" || !navigator.onLine);
async function saved(error, point) {
  const bundle = unreachable(error) ? await offlineStore.get() : null;
  const area = roundPoint(point?.latitude, point?.longitude);
  if (
    bundle?.release &&
    (!area ||
      (area.lat2 === bundle.area.lat2 && area.lon2 === bundle.area.lon2))
  )
    return bundle;
  throw error;
}
const api = {
  fetchCurrentRelease: (options) =>
    onlineApi
      .fetchCurrentRelease(options)
      .catch(async (error) => (await saved(error)).release),
  async fetchAssessment(point, releaseId, options) {
    try {
      return await onlineApi.fetchAssessment(point, releaseId, options);
    } catch (error) {
      const bundle = await saved(error, point);
      if (!bundle.assessment || bundle.release.releaseId !== releaseId)
        throw error;
      return { ...bundle.assessment, point };
    }
  },
};

export function useHazardAssessment(location) {
  const controller = useRef(null);
  const [session, setSession] = useState({
    phase: "loading_release",
    release: null,
    assessment: null,
    error: null,
    requestId: 0,
  });
  useEffect(() => {
    const next = createAssessmentSession({ api, onChange: setSession });
    controller.current = next;
    next.select({ latitude: location.lat, longitude: location.lon });
    return () => {
      next.dispose();
      controller.current = null;
    };
  }, [location.lat, location.lon]);
  return {
    session,
    retry: () => controller.current?.retry(),
    refresh: () => controller.current?.refresh(),
  };
}
