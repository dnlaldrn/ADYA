# Phase 2: Creating the Weather API Endpoint (Open-Meteo)

## Overview
This phase adds a new backend API endpoint that fetches weather forecast data from the Open-Meteo API based on latitude, longitude, and forecast days.

## About Open-Meteo
Open-Meteo is a free weather API that does not require an API key for basic usage. It provides forecast data including temperature, precipitation, wind, etc.
Documentation: https://open-meteo.com/

## Steps

### 1. Add Dependencies (if needed)
Our Node.js server uses native `fetch` (Node 18+). If you are using an older Node version, you may need to install `node-fetch` or use a built-in alternative.
Check Node version: `node --version` (should be >=18). The project likely uses Node 24 as per README.

If you need to install a fetch polyfill (unlikely), run:
```bash
npm install node-fetch
```
and import it appropriately.

### 2. Create the Weather API Route
We will add a new route in `server/http/app.mjs` (or create a separate file and integrate). For simplicity, we'll modify `app.mjs`.

#### 2.1. Open `server/http/app.mjs`
Locate the `createApp` function where other routes are defined.

#### 2.2. Add the Weather Route
Insert the following code block before the final `reply(response, 404, ...)` line (inside the try block, after existing routes):

```javascript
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
```

### 3. Understand the Response Format
The Open-Meteo API returns a JSON object with:
- `latitude`, `longitude`, `generationtime_ms`, `utc_offset_seconds`, `timezone`, `timezone_abbreviation`
- `daily`: an object containing arrays for each day:
  - `time`: array of dates (YYYY-MM-DD)
  - `weathercode`: array of weather condition codes (see https://open-meteo.com/en/docs#weathercode)
  - `temperature_2m_max`: max temperature (°C)
  - `temperature_2m_min`: min temperature (°C)
  - `precipitation_sum`: total precipitation (mm)
  - `windspeed_10m_max`: max wind speed (km/h)

You can convert weather codes to descriptions using a mapping table.

### 4. Test the Endpoint
Start the server (if not already running):
```bash
npm run dev   # or whatever command starts the Node API
```
Then test with curl or browser:
```
http://localhost:3001/api/weather?latitude=14.58&longitude=121.05&days=3
```
(Adjust coordinates as needed; example is for Batangas, Philippines.)

You should see a JSON response with forecast data.

### 5. Error Handling
The route includes basic error handling for missing/invalid parameters and upstream API failures. Errors are logged via the existing logger.

## Next Steps
Proceed to Phase 3: Creating the AI Chat Endpoint that uses Ollama and Qwen to generate responses, optionally incorporating weather data.
