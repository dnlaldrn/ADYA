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
export function createApp({
  store,
  assessPoint = defaultAssessment,
  logger = createLogger(),
  clock,
} = {}) {
  return createServer(
    { requestTimeout: 15000, headersTimeout: 10000 },
    async (request, response) => {
      let releaseId = null;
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
          releaseId = input.releaseId;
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
        // Weather endpoint
        if (request.url.startsWith('/api/weather?') && request.method === 'GET') {
          // Parse query parameters
          const url = new URL(request.url, `http://${request.headers.host}`);
          const latitude = url.searchParams.get('latitude');
          const longitude = url.searchParams.get('longitude');
          const days = url.searchParams.get('days') || '3'; // default 3 days

          // Validate parameters
          if (!latitude || !longitude) {
            return reply(response, 400, { error: { code: 'invalid_params', message: 'Latitude and longitude are required', retryable: false } });
          }

          const latNum = parseFloat(latitude);
          const lonNum = parseFloat(longitude);
          const daysNum = parseInt(days, 10);

          if (isNaN(latNum) || isNaN(lonNum) || isNaN(daysNum) || daysNum < 1 || daysNum > 16) {
            return reply(response, 400, { error: { code: 'invalid_params', message: 'Invalid latitude, longitude, or days (1-16)', retryable: false } });
          }

          // Call Open-Meteo API
          const openMeteoUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latNum}&longitude=${lonNum}&daily=weathercode,temperature_2m_max,temperature_2m_min,precipitation_sum,windspeed_10m_max&timezone=auto&forecast_days=${daysNum}`;

          try {
            const meteoResponse = await fetch(openMeteoUrl);
            if (!meteoResponse.ok) {
              throw new Error(`Open-Meteo API error: ${meteoResponse.status}`);
            }
            const meteoData = await meteoResponse.json();
            return reply(response, 200, meteoData);
          } catch (meteoError) {
            logger.event('weather_api_error', { error: meteoError.message });
            return reply(response, 502, { error: { code: 'bad_gateway', message: 'Failed to fetch weather data', retryable: true } });
          }
        }

        // Chat endpoint
        if (request.url === '/api/chat' && request.method === 'POST') {
          const requestBody = await readBody(request);
          const { message, latitude, longitude } = requestBody;

          if (!message || typeof message !== 'string') {
            return reply(response, 400, { error: { code: 'invalid_params', message: 'Message is required and must be a string', retryable: false } });
          }

          // System prompt defining Scout the duck character
          const systemPrompt = `You are Scout, a friendly and knowledgeable duck character who helps residents with hazard and weather information. You speak in a warm, approachable tone. You can provide weather forecasts and general advice.`;

          let userMessage = message;
          if (latitude !== undefined && longitude !== undefined) {
            try {
              const latNum = parseFloat(latitude);
              const lonNum = parseFloat(longitude);
              if (!isNaN(latNum) && !isNaN(lonNum)) {
                const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latNum}&longitude=${lonNum}&daily=weathercode,temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto&forecast_days=1`;
                const weatherRes = await fetch(weatherUrl);
                if (weatherRes.ok) {
                  const weatherData = await weatherRes.json();
                  // Extract today's weather
                  const today = weatherData.daily.time[0];
                  const weatherCode = weatherData.daily.weathercode[0];
                  const tempMax = weatherData.daily.temperature_2m_max[0];
                  const tempMin = weatherData.daily.temperature_2m_min[0];
                  const precip = weatherData.daily.precipitation_sum[0];

                  // Map weather code to description (simplified mapping)
                  const weatherDescriptions = {
                    0: "Clear sky",
                    1: "Mainly clear",
                    2: "Partly cloudy",
                    3: "Overcast",
                    45: "Fog",
                    48: "Depositing rime fog",
                    51: "Light drizzle",
                    53: "Moderate drizzle",
                    55: "Dense drizzle",
                    56: "Light freezing drizzle",
                    57: "Dense freezing drizzle",
                    61: "Slight rain",
                    63: "Moderate rain",
                    65: "Heavy rain",
                    66: "Light freezing rain",
                    67: "Heavy freezing rain",
                    71: "Slight snow fall",
                    73: "Moderate snow fall",
                    75: "Heavy snow fall",
                    77: "Snow grains",
                    80: "Slight rain showers",
                    81: "Moderate rain showers",
                    82: "Violent rain showers",
                    85: "Slight snow showers",
                    86: "Heavy snow showers",
                    95: "Thunderstorm",
                    96: "Thunderstorm with slight hail",
                    99: "Thunderstorm with heavy hail"
                  };
                  const description = weatherDescriptions[weatherCode] || "Unknown";

                  userMessage = `Current weather at latitude ${latitude}, longitude ${longitude} (as of ${today}): ${description}, max temp ${tempMax}°C, min temp ${tempMin}°C, precipitation ${precip}mm. User question: ${message}`;
                }
              }
            } catch (weatherError) {
              // If weather fetch fails, we just proceed without weather context
              logger.event('weather_fetch_failed_in_chat', { error: weatherError.message });
            }
          }

          // Prepare the Ollama API request
          const ollamaPayload = {
            model: 'qwen2.5:3b-instruct', // or whatever model you pulled
            prompt: `${systemPrompt}\n\nUser: ${userMessage}\n\nScout:`,
            stream: false // we want a single response
          };

          try {
            const ollamaResponse = await fetch('http://localhost:11434/api/generate', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json'
              },
              body: JSON.stringify(ollamaPayload)
            });

            if (!ollamaResponse.ok) {
              throw new Error(`Ollama API error: ${ollamaResponse.status}`);
            }

            const ollamaData = await ollamaResponse.json();
            const aiResponse = ollamaData.response.trim();

            return reply(response, 200, { response: aiResponse });
          } catch (ollamaError) {
            logger.event('ollama_api_error', { error: ollamaError.message });
            return reply(response, 502, { error: { code: 'bad_gateway', message: 'Failed to get response from AI model', retryable: true } });
          }
        }

        reply(response, 404, {
          error: { code: "not_found", retryable: false },
        });
      }
      catch (error) {
        if (error instanceof ContractError) {
          logger.event("invalid_request");
          return reply(response, 400, {
            error: { code: "invalid_request", retryable: false },
          });
        }
        if (error instanceof ReleaseUnavailable)
          return reply(response, 503, {
            error: { code: "release_unavailable", retryable: true, releaseId },
          });
        logger.event("service_unavailable", { releaseId });
        reply(response, 503, {
          error: { code: "service_unavailable", retryable: true, releaseId },
        });
      }
    },
  );
}
