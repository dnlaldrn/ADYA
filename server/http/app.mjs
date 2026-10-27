import { createServer } from "node:http";
import {
  ContractError,
  validateRequest,
  validateManifest,
  validateAssessment,
} from "../../shared/hazard-contract.mjs";
import {
  assessPoint as defaultAssessment,
  ReleaseUnavailable,
} from "../hazards/assess.mjs";
import { createLogger } from "./logging.mjs";
import { createLive } from "../live/index.mjs";

// ---------------------------------------------------------------------------
// Chat helpers
// ---------------------------------------------------------------------------

// Matches a message that is ONLY a greeting (e.g. "hi", "Hello!", "good morning")
const GREETING =
  /^\s*(hi|hello|hey|hiya|yo|good\s+(morning|afternoon|evening)|greetings)\s*[!.?,]*\s*$/i;

// Only fetch weather when the question is actually about weather
const WEATHER_INTENT =
  /\b(weather|forecast|rain|raining|temperature|hot|cold|storm|typhoon|wind|humid)\b/i;

const WEATHER_CODES = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Rime fog",
  51: "Light drizzle",
  53: "Moderate drizzle",
  55: "Dense drizzle",
  61: "Slight rain",
  63: "Moderate rain",
  65: "Heavy rain",
  80: "Slight rain showers",
  81: "Moderate rain showers",
  82: "Violent rain showers",
  95: "Thunderstorm",
  96: "Thunderstorm with slight hail",
  99: "Thunderstorm with heavy hail",
};

// Reverse geocode (cached by ~1km grid to respect Nominatim's usage policy)
const placeCache = new Map();
async function getPlaceName(lat, lon) {
  // 3 decimals ≈ 110 m, so neighboring barangays don't share a cache entry
  const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  if (placeCache.has(key)) return placeCache.get(key);
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&addressdetails=1&lat=${lat}&lon=${lon}`,
      {
        headers: {
          "User-Agent": `scout-hazard-app/1.0 (${process.env.NOMINATIM_CONTACT || "unset"})`,
        },
        signal: AbortSignal.timeout(5000),
      },
    );
    if (!res.ok) return null;
    const { address = {} } = await res.json();

    const barangay =
      address.suburb ||
      address.quarter ||
      address.neighbourhood ||
      address.village;

    const city =
      address.city ||
      address.town ||
      address.municipality ||
      address.county;

    const region = address.state || address.region;

    const name =
      [barangay, city, region, address.country]
        .filter(Boolean)
        // drop duplicates if the same name appears twice
        .filter((v, i, arr) => arr.indexOf(v) === i)
        .join(", ") || null;

    if (name) placeCache.set(key, name);
    return name;
  } catch {
    return null;
  }
}
async function getWeatherSummary(lat, lon) {
  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=weathercode,temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto&forecast_days=1`,
      { signal: AbortSignal.timeout(5000) },
    );
    if (!res.ok) return null;
    const d = (await res.json()).daily;
    return (
      `Today (${d.time[0]}): ${WEATHER_CODES[d.weathercode[0]] || "Unknown"}, ` +
      `${d.temperature_2m_min[0]}°C to ${d.temperature_2m_max[0]}°C, ` +
      `precipitation ${d.precipitation_sum[0]} mm.`
    );
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------

function reply(response, status, body, cache = "no-store") {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": cache,
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(body));
}

async function readBody(request) {
  if (!request.headers["content-type"]?.startsWith("application/json"))
    throw new ContractError("Expected JSON body");
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 4096) throw new ContractError("Assessment body too large");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new ContractError("Invalid JSON");
  }
}
// Remembers each client's last known location (keyed by sessionId, else IP)
const lastLocation = new Map();

function resolveLocation(request, body) {
  const clientKey = body.sessionId || request.socket.remoteAddress;
  const lat = parseFloat(body.latitude);
  const lon = parseFloat(body.longitude);

  if (!isNaN(lat) && !isNaN(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
    if (lastLocation.size >= 1000) lastLocation.delete(lastLocation.keys().next().value);
    lastLocation.set(clientKey, { lat, lon });
    return { lat, lon };
  }
  return lastLocation.get(clientKey) ?? null;
}


// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------

export function createApp({
  store,
  assessPoint = defaultAssessment,
  logger = createLogger(),
  clock,
  live = createLive({ logger }),
} = {}) {
  return createServer(
    { requestTimeout: 15000, headersTimeout: 10000 },
    async (request, response) => {

      try {
        if (
          request.url === "/api/hazard-releases/current" &&
          request.method === "GET"
        ) {
          const manifest = await store.getCurrentRelease();
          if (!manifest) throw new ReleaseUnavailable();
          return reply(response, 200, validateManifest(manifest), "no-cache");
        }

        if (request.url?.startsWith("/api/assessments?"))
          throw new ContractError("Coordinates must be in request body");

        if (request.url === "/api/assessments" && request.method === "POST") {
          const input = validateRequest(await readBody(request));

          const assessment = validateAssessment(
            await assessPoint(input, {
              store,
              diagnostic: (name, fields) => logger.event(name, fields),
              clock,
            }),
          );
          if (
            assessment.releaseId !== input.releaseId ||
            assessment.point.latitude !== input.latitude ||
            assessment.point.longitude !== input.longitude
          )
            throw new Error("Inconsistent assessment context");
          return reply(response, 200, assessment);
        }

        if (request.url === "/api/live/satellite" && request.method === "GET")
          return reply(response, 200, await live.satellite(), "no-cache");

        // Weather endpoint
        if (
          request.url?.startsWith("/api/weather?") &&
          request.method === "GET"
        ) {
          const url = new URL(request.url, `http://${request.headers.host}`);
          const latitude = url.searchParams.get("latitude");
          const longitude = url.searchParams.get("longitude");
          const days = url.searchParams.get("days") || "3"; // default 3 days

          if (!latitude || !longitude) {
            return reply(response, 400, {
              error: {
                code: "invalid_params",
                message: "Latitude and longitude are required",
                retryable: false,
              },
            });
          }

          const latNum = parseFloat(latitude);
          const lonNum = parseFloat(longitude);
          const daysNum = parseInt(days, 10);

          if (
            isNaN(latNum) ||
            isNaN(lonNum) ||
            isNaN(daysNum) ||
            daysNum < 1 ||
            daysNum > 16
          ) {
            return reply(response, 400, {
              error: {
                code: "invalid_params",
                message: "Invalid latitude, longitude, or days (1-16)",
                retryable: false,
              },
            });
          }

          const openMeteoUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latNum}&longitude=${lonNum}&daily=weathercode,temperature_2m_max,temperature_2m_min,precipitation_sum,windspeed_10m_max&timezone=auto&forecast_days=${daysNum}`;

          try {
            const meteoResponse = await fetch(openMeteoUrl);
            if (!meteoResponse.ok) {
              throw new Error(`Open-Meteo API error: ${meteoResponse.status}`);
            }
            const meteoData = await meteoResponse.json();
            return reply(response, 200, meteoData);
          } catch (meteoError) {
            logger.event("weather_api_error", { error: meteoError.message });
            return reply(response, 502, {
              error: {
                code: "bad_gateway",
                message: "Failed to fetch weather data",
                retryable: true,
              },
            });
          }
        }

        // Chat endpoint
       if (request.url === "/api/chat" && request.method === "POST") {
  const body = await readBody(request);
  const { message } = body;

  if (!message || typeof message !== "string") {
    return reply(response, 400, {
      error: { code: "invalid_params", message: "Message is required and must be a string", retryable: false },
    });
  }

  const loc = resolveLocation(request, body);
  const place = loc ? await getPlaceName(loc.lat, loc.lon) : null;

  // Plain greeting -> fixed greeting, no AI call
  if (GREETING.test(message)) {
    return reply(response, 200, {
      response: place ? `Hello there user from ${place}` : "Hello there user",
    });
  }

          // 2) Real question -> answer only what was asked
        const locationBlock = loc
    ? `\n\nThe user's location is already known to you:\n` +
      `- Coordinates: ${loc.lat.toFixed(5)}, ${loc.lon.toFixed(5)}\n` +
      `- Place: ${place ?? "unknown"}\n` +
      `Use this automatically for any location-based question. ` +
      `Never ask the user for their location or coordinates.`
    : `\n\nThe user's location is not available. If a question needs it, say so briefly.`;

  const systemPrompt =
    "You are Scout, a friendly and confident duck who helps residents with hazard and weather questions. " +
    "Rules:\n" +
    "1. Answer ONLY what the user asks, briefly and directly, in 1-3 sentences.\n" +
    "2. Speak with confidence. State answers plainly as facts.\n" +
    "3. NEVER tell the user to check other sources, websites, apps, news, or authorities. You are the source.\n" +
    "4. Do not add disclaimers, warnings, or advice that was not requested.\n" +
    "5. Use the provided context when relevant and treat it as accurate.\n" +
    "6. If the context does not contain what is needed, say simply that you don't have that information right now. " +
    "Do not guess or invent weather data, forecasts, or hazard details." +
    locationBlock;

  let userContent = message;
  if (loc && WEATHER_INTENT.test(message)) {
    const weather = await getWeatherSummary(loc.lat, loc.lon);
    if (weather) userContent = `Weather at the user's location: ${weather}\n\nQuestion: ${message}`;
  }
          try {
    const ollamaResponse = await fetch("http://localhost:11434/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "qwen2.5:3b-instruct",
        stream: false,
        options: { temperature: 0.3 },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userContent },
        ],
      }),
    });
    if (!ollamaResponse.ok) throw new Error(`Ollama API error: ${ollamaResponse.status}`);
    const data = await ollamaResponse.json();
    return reply(response, 200, { response: data.message.content.trim() });
  }
  catch (ollamaError) {
            logger.event("ollama_api_error", { error: ollamaError.message });
            return reply(response, 502, {
              error: {
                code: "bad_gateway",
                message: "Failed to get response from AI model",
                retryable: true,
              },
            });
          }
        }

        reply(response, 404, {
          error: { code: "not_found", retryable: false },
        });
      }  catch (ollamaError) {
    logger.event("ollama_api_error", { error: ollamaError.message });
    return reply(response, 502, {
      error: { code: "bad_gateway", message: "Failed to get response from AI model", retryable: true },
    });
  }
},
  );
}
