import type { AppSettings, LocationCandidate, WeatherSnapshot } from "./types";

const REQUEST_TIMEOUT_MS = 6_000;
const WEATHER_CACHE_MS = 20 * 60 * 1_000;
const weatherCache = new Map<
  string,
  { expiresAt: number; weather: WeatherSnapshot }
>();
let openMeteoUnavailableUntil = 0;

interface GeocodingResponse {
  results?: Array<{
    id: number;
    name: string;
    latitude: number;
    longitude: number;
    timezone?: string;
    country?: string;
    admin1?: string;
  }>;
}

interface ForecastResponse {
  current?: {
    time?: string;
    temperature_2m?: number;
    relative_humidity_2m?: number;
    precipitation?: number;
    weather_code?: number;
  };
  daily?: {
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    precipitation_sum?: number[];
    precipitation_probability_max?: number[];
    weather_code?: number[];
  };
}

interface MetForecastResponse {
  properties?: {
    timeseries?: Array<{
      time?: string;
      data?: {
        instant?: {
          details?: {
            air_temperature?: number;
            relative_humidity?: number;
          };
        };
        next_1_hours?: {
          summary?: { symbol_code?: string };
          details?: {
            precipitation_amount?: number;
            probability_of_precipitation?: number;
          };
        };
        next_6_hours?: {
          summary?: { symbol_code?: string };
        };
      };
    }>;
  };
}

function requestSignal() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  return { signal: controller.signal, cancel: () => clearTimeout(timer) };
}

function requireNumber(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${label}を取得できませんでした。`);
  }
  return value;
}

function firstNumber(value: unknown, label: string): number {
  if (!Array.isArray(value)) throw new Error(`${label}を取得できませんでした。`);
  return requireNumber(value[0], label);
}

export function weatherCodeLabel(code: number): string {
  if (code === 0) return "快晴";
  if ([1, 2].includes(code)) return "晴れ";
  if (code === 3) return "くもり";
  if ([45, 48].includes(code)) return "霧";
  if ([51, 53, 55, 56, 57].includes(code)) return "霧雨";
  if ([61, 63, 65, 66, 67].includes(code)) return "雨";
  if ([71, 73, 75, 77].includes(code)) return "雪";
  if ([80, 81, 82].includes(code)) return "にわか雨";
  if ([85, 86].includes(code)) return "にわか雪";
  if ([95, 96, 99].includes(code)) return "雷雨";
  return "天候不明";
}

function weatherCodeFromSymbol(symbol = ""): number {
  const value = symbol.toLowerCase();
  if (value.includes("thunder")) return 95;
  if (value.includes("snow")) return value.includes("showers") ? 85 : 71;
  if (value.includes("sleet")) return 67;
  if (value.includes("rain")) return value.includes("showers") ? 80 : 61;
  if (value.includes("fog")) return 45;
  if (value.includes("cloudy")) {
    return value.includes("partly") ? 2 : 3;
  }
  if (value.includes("fair")) return 1;
  if (value.includes("clear")) return 0;
  return 3;
}

function dateInTimezone(value: string | Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(typeof value === "string" ? new Date(value) : value);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export async function searchJapaneseLocations(query: string): Promise<LocationCandidate[]> {
  const search = query.trim();
  if (search.length < 2) return [];

  const params = new URLSearchParams({
    name: search,
    count: "8",
    language: "ja",
    format: "json",
    countryCode: "JP",
  });
  const timeout = requestSignal();
  try {
    const response = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`,
      { signal: timeout.signal },
    );
    if (!response.ok) throw new Error("地域検索サービスに接続できませんでした。");
    const data = (await response.json()) as GeocodingResponse;
    return (data.results ?? []).map((item) => ({
      id: item.id,
      name: item.name,
      admin1: item.admin1 ?? null,
      country: item.country ?? "日本",
      latitude: item.latitude,
      longitude: item.longitude,
      timezone: item.timezone ?? "Asia/Tokyo",
    }));
  } finally {
    timeout.cancel();
  }
}

async function fetchOpenMeteoWeather(settings: AppSettings): Promise<WeatherSnapshot> {
  const params = new URLSearchParams({
    latitude: String(settings.latitude),
    longitude: String(settings.longitude),
    current: "temperature_2m,relative_humidity_2m,precipitation,weather_code",
    daily:
      "temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,weather_code",
    timezone: settings.timezone,
    forecast_days: "1",
  });
  const timeout = requestSignal();
  try {
    const response = await fetch(
      `https://api.open-meteo.com/v1/forecast?${params.toString()}`,
      {
        signal: timeout.signal,
        headers: {
          accept: "application/json",
          "user-agent": "My-AI-Closet/1.0",
        },
      },
    );
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 240);
      throw new Error(`Open-Meteo Forecast API ${response.status}: ${detail}`);
    }
    const data = (await response.json()) as ForecastResponse;
    const current = data.current;
    const daily = data.daily;
    if (!current || !daily || !current.time) {
      throw new Error("天気データの形式が正しくありません。");
    }
    const weatherCode =
      typeof current.weather_code === "number"
        ? current.weather_code
        : firstNumber(daily.weather_code, "天候");
    const probability = daily.precipitation_probability_max?.[0];

    return {
      locationName: settings.locationName,
      observedAt: current.time,
      weatherCode,
      weatherLabel: weatherCodeLabel(weatherCode),
      currentTemperature: requireNumber(current.temperature_2m, "現在気温"),
      maxTemperature: firstNumber(daily.temperature_2m_max, "最高気温"),
      minTemperature: firstNumber(daily.temperature_2m_min, "最低気温"),
      humidity: requireNumber(current.relative_humidity_2m, "湿度"),
      currentPrecipitation: requireNumber(current.precipitation, "現在の降水量"),
      precipitationSum: firstNumber(daily.precipitation_sum, "降水量"),
      precipitationProbability:
        typeof probability === "number" && Number.isFinite(probability) ? probability : null,
    };
  } finally {
    timeout.cancel();
  }
}

async function fetchMetNorwayWeather(settings: AppSettings): Promise<WeatherSnapshot> {
  const params = new URLSearchParams({
    lat: settings.latitude.toFixed(4),
    lon: settings.longitude.toFixed(4),
  });
  const timeout = requestSignal();
  try {
    const response = await fetch(
      `https://api.met.no/weatherapi/locationforecast/2.0/compact?${params.toString()}`,
      {
        signal: timeout.signal,
        headers: {
          accept: "application/json",
          "user-agent":
            "MyAICloset/1.0 https://my-ai-closet-jp-2026.shusilyu-465-tls.chatgpt.site",
        },
      },
    );
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 240);
      throw new Error(`MET Norway Locationforecast ${response.status}: ${detail}`);
    }
    const data = (await response.json()) as MetForecastResponse;
    const timeseries = data.properties?.timeseries ?? [];
    const current = timeseries[0];
    const currentDetails = current?.data?.instant?.details;
    if (!current?.time || !currentDetails) {
      throw new Error("MET Norwayの天気データ形式が正しくありません。");
    }

    const today = dateInTimezone(new Date(), settings.timezone);
    const todaySeries = timeseries.filter(
      (item) => item.time && dateInTimezone(item.time, settings.timezone) === today,
    );
    const dailySeries = todaySeries.length > 0 ? todaySeries : timeseries.slice(0, 24);
    const temperatures = dailySeries
      .map((item) => item.data?.instant?.details?.air_temperature)
      .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
    if (temperatures.length === 0) {
      throw new Error("MET Norwayから当日の気温を取得できませんでした。");
    }

    const precipitationValues = dailySeries
      .map((item) => item.data?.next_1_hours?.details?.precipitation_amount)
      .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
    const probabilities = dailySeries
      .map((item) => item.data?.next_1_hours?.details?.probability_of_precipitation)
      .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
    const symbol =
      current.data?.next_1_hours?.summary?.symbol_code ??
      current.data?.next_6_hours?.summary?.symbol_code ??
      "cloudy";
    const weatherCode = weatherCodeFromSymbol(symbol);

    return {
      locationName: settings.locationName,
      observedAt: current.time,
      weatherCode,
      weatherLabel: weatherCodeLabel(weatherCode),
      currentTemperature: requireNumber(currentDetails.air_temperature, "現在気温"),
      maxTemperature: Math.max(...temperatures),
      minTemperature: Math.min(...temperatures),
      humidity: requireNumber(currentDetails.relative_humidity, "湿度"),
      currentPrecipitation:
        current.data?.next_1_hours?.details?.precipitation_amount ?? 0,
      precipitationSum: precipitationValues.reduce((total, value) => total + value, 0),
      precipitationProbability:
        probabilities.length > 0 ? Math.max(...probabilities) : null,
    };
  } finally {
    timeout.cancel();
  }
}

export async function fetchWeather(settings: AppSettings): Promise<WeatherSnapshot> {
  const cacheKey = `${settings.latitude.toFixed(4)},${settings.longitude.toFixed(4)}`;
  const cached = weatherCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.weather;

  let openMeteoError: unknown = null;
  if (Date.now() >= openMeteoUnavailableUntil) {
    try {
      const weather = await fetchOpenMeteoWeather(settings);
      weatherCache.set(cacheKey, {
        expiresAt: Date.now() + WEATHER_CACHE_MS,
        weather,
      });
      return weather;
    } catch (error) {
      openMeteoError = error;
      if (error instanceof Error && error.message.includes("API 429")) {
        openMeteoUnavailableUntil = Date.now() + 6 * 60 * 60 * 1_000;
      }
      console.warn("Open-Meteo forecast unavailable; trying MET Norway", error);
    }
  }

  try {
    const weather = await fetchMetNorwayWeather(settings);
    weatherCache.set(cacheKey, {
      expiresAt: Date.now() + WEATHER_CACHE_MS,
      weather,
    });
    return weather;
  } catch (metNorwayError) {
    const primaryMessage =
      openMeteoError instanceof Error ? openMeteoError.message : "Open-Meteoを利用できません。";
    const fallbackMessage =
      metNorwayError instanceof Error ? metNorwayError.message : "MET Norwayを利用できません。";
    throw new Error(`${primaryMessage} / ${fallbackMessage}`);
  }
}

export async function getWeatherSafely(settings: AppSettings): Promise<{
  weather: WeatherSnapshot | null;
  warning: string | null;
}> {
  try {
    return { weather: await fetchWeather(settings), warning: null };
  } catch (error) {
    console.error("Weather fetch failed", error);
    return {
      weather: null,
      warning: "天気情報を取得できなかったため、天候を考慮せず提案しています。",
    };
  }
}
