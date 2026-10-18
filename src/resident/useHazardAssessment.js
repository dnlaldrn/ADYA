import { useEffect, useRef, useState } from "react";
import * as api from "./hazardApi";
import { createAssessmentSession } from "./assessmentSession";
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
