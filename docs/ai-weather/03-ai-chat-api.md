# Phase 3: Creating the AI Chat Endpoint (Qwen via Ollama)

## Overview
This phase adds a backend API endpoint that accepts a user message and uses the local Qwen model (via Ollama) to generate a response. The AI will be prompted to act as "Scout the duck character" and can answer questions about weather (optionally using data from the weather API).

## About Ollama API
Ollama exposes a REST API at `http://localhost:11434/api/generate` (or `/api/chat` for chat models). We'll use the `/api/generate` endpoint for simplicity.

## Steps

### 1. Ensure Ollama is Running
From Phase 1, Ollama should be running and the Qwen model pulled.

### 2. Add the Chat API Route
We'll add another route in `server/http/app.mjs`, similar to the weather route.

#### 2.1. Open `server/http/app.mjs`

#### 2.2. Add the Chat Route
Insert the following code block before the final 404 response (inside the try block):

```javascript
      if (request.url === '/api/chat' && request.method === 'POST') {
        const requestBody = await readBody(request);
        const { message, latitude, longitude } = requestBody; // optional location for weather context

        if (!message || typeof message !== 'string') {
          return reply(response, 400, { error: { code: 'invalid_params', message: 'Message is required and must be a string', retryable: false } });
        }

        // Build a system prompt that defines the AI's persona and capabilities
        let systemPrompt = `You are Scout, a friendly and knowledgeable duck character who helps residents with hazard and weather information. You speak in a warm, approachable tone. You can provide weather forecasts and general advice.`;
        
        // If latitude and longitude are provided, we could fetch weather and include it in the prompt.
        // For simplicity, we'll leave it to the frontend to optionally call the weather API and include data in the message.
        // Alternatively, we can fetch weather here and augment the prompt.
        // We'll implement a simple version: if coordinates are given, fetch weather and add context.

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
```

### 3. Notes on the Implementation
- We used the `/api/generate` endpoint with a prompt that includes a system message and the user message.
- The model is specified as `qwen2.5:3b-instruct`. Change if you used a different model.
- We set `stream: false` to get the full response at once. For streaming, you would need to handle events.
- We optionally fetch current weather for the given coordinates and prepend it to the user message to give the model context.
- Error handling includes catching failures from the Ollama API and returning a 502.

### 4. Test the Endpoint

```bash Start the server (if not already running). Test with curl:
Invoke-RestMethod -Method Post -Uri http://192.168.254.113:3001/api/chat `
  -ContentType "application/json" `
  -Body '{"message": "What is the weather like today?"}' ```
You should get a response from Scout.

Test with coordinates:
```bash
Invoke-RestMethod -Method Post -Uri http://192.168.254.113:3001/api/chat `
  -ContentType "application/json" `
  -Body '{"message": "Should I bring an umbrella today?", "latitude": 14.58, "longitude": 121.05}'
```

### 5. Security and Performance Considerations
- The endpoint is open; in a production environment you might want to add rate limiting or authentication.
- The first request may be slower as the model loads; subsequent requests are faster.
- Consider keeping the model loaded in memory (Ollama does this by default).

## Next Steps
Proceed to Phase 4: Enhancing the Frontend ChatPanel to interact with the new APIs and display the duck character as the AI.
