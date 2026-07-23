import type {
  AppSettings,
  Condition,
  Garment,
  GarmentInput,
  LocationCandidate,
  OutfitHistory,
  WeatherSnapshot,
} from "@/lib/types";
import { getD1 } from "./index";
import { ensureDatabase } from "./runtime";

interface GarmentRow {
  id: string;
  name: string;
  type: "top" | "bottom";
  category: string;
  sleeve_type: "short" | "long" | "none";
  primary_color: string;
  secondary_color: string | null;
  pattern: string;
  material: string | null;
  thickness: string;
  silhouette: string;
  fit: string;
  season: string;
  style_tags: string;
  formality: string;
  temperature_min: number | null;
  temperature_max: number | null;
  rain_suitability: number | null;
  group_code: string | null;
  image_url: string | null;
  available: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

interface HistoryRow {
  id: string;
  date: string;
  top_id: string;
  bottom_id: string;
  context: Condition;
  weather_snapshot: string | null;
  temperature_high: number | null;
  temperature_low: number | null;
  humidity: number | null;
  recommendation_rank: number | null;
  created_at: string;
  updated_at: string;
}

interface SettingsRow {
  id: string;
  location_name: string;
  admin1: string | null;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
  created_at: string;
  updated_at: string;
}

function parseList(value: string): string[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function mapGarment(row: GarmentRow): Garment {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    category: row.category,
    sleeveType: row.sleeve_type,
    primaryColor: row.primary_color,
    secondaryColor: row.secondary_color,
    pattern: row.pattern,
    material: row.material,
    thickness: row.thickness,
    silhouette: row.silhouette,
    fit: row.fit,
    season: parseList(row.season),
    styleTags: parseList(row.style_tags),
    formality: row.formality,
    temperatureMin: row.temperature_min,
    temperatureMax: row.temperature_max,
    rainSuitability: row.rain_suitability,
    groupCode: row.group_code,
    imageUrl: row.image_url,
    available: Boolean(row.available),
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapHistory(row: HistoryRow): OutfitHistory {
  return {
    id: row.id,
    date: row.date,
    topId: row.top_id,
    bottomId: row.bottom_id,
    context: row.context,
    weatherSnapshot: row.weather_snapshot,
    temperatureHigh: row.temperature_high,
    temperatureLow: row.temperature_low,
    humidity: row.humidity,
    recommendationRank: row.recommendation_rank,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSettings(row: SettingsRow): AppSettings {
  return {
    id: row.id,
    locationName: row.location_name,
    admin1: row.admin1,
    country: row.country,
    latitude: row.latitude,
    longitude: row.longitude,
    timezone: row.timezone,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listGarments(): Promise<Garment[]> {
  await ensureDatabase();
  const result = await getD1()
    .prepare("SELECT * FROM garments ORDER BY type ASC, name COLLATE NOCASE ASC")
    .all<GarmentRow>();
  return result.results.map(mapGarment);
}

export async function listHistory(limit = 120): Promise<OutfitHistory[]> {
  await ensureDatabase();
  const result = await getD1()
    .prepare("SELECT * FROM outfit_history ORDER BY date DESC LIMIT ?")
    .bind(limit)
    .all<HistoryRow>();
  return result.results.map(mapHistory);
}

export async function getSettings(): Promise<AppSettings> {
  await ensureDatabase();
  const row = await getD1()
    .prepare("SELECT * FROM app_settings WHERE id = 'default'")
    .first<SettingsRow>();
  if (!row) throw new Error("地域設定を読み込めませんでした。");
  return mapSettings(row);
}

export async function saveSettings(input: LocationCandidate): Promise<AppSettings> {
  await ensureDatabase();
  if (
    !input.name.trim() ||
    !Number.isFinite(input.latitude) ||
    !Number.isFinite(input.longitude)
  ) {
    throw new Error("地域情報が正しくありません。");
  }
  const now = new Date().toISOString();
  const timezone = input.timezone.startsWith("Asia/") ? input.timezone : "Asia/Tokyo";
  await getD1()
    .prepare(`
      INSERT INTO app_settings (
        id, location_name, admin1, country, latitude, longitude, timezone, created_at, updated_at
      ) VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        location_name = excluded.location_name,
        admin1 = excluded.admin1,
        country = excluded.country,
        latitude = excluded.latitude,
        longitude = excluded.longitude,
        timezone = excluded.timezone,
        updated_at = excluded.updated_at
    `)
    .bind(
      input.name.trim(),
      input.admin1?.trim() || null,
      input.country.trim() || "日本",
      input.latitude,
      input.longitude,
      timezone,
      now,
      now,
    )
    .run();
  return getSettings();
}

export async function saveGarment(input: GarmentInput): Promise<Garment> {
  await ensureDatabase();
  const d1 = getD1();
  const name = input.name.trim();
  const category = input.category.trim();
  const primaryColor = input.primaryColor.trim().toLowerCase();
  if (!name || !category || !primaryColor) {
    throw new Error("名前・カテゴリ・メインカラーは必須です。");
  }

  const id = input.id ?? `${input.type === "top" ? "TOP" : "BOT"}_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const existing = await d1
    .prepare("SELECT id FROM garments WHERE id = ?")
    .bind(id)
    .first<{ id: string }>();

  if (existing) {
    await d1
      .prepare(`
        UPDATE garments SET
          name = ?, type = ?, category = ?, sleeve_type = ?, primary_color = ?,
          secondary_color = ?, pattern = ?, material = ?, thickness = ?,
          silhouette = ?, fit = ?, season = ?, style_tags = ?, formality = ?,
          temperature_min = ?, temperature_max = ?, rain_suitability = ?,
          group_code = ?, image_url = ?, available = ?, notes = ?, updated_at = ?
        WHERE id = ?
      `)
      .bind(
        name,
        input.type,
        category,
        input.sleeveType,
        primaryColor,
        input.secondaryColor?.trim().toLowerCase() || null,
        input.pattern?.trim() || "solid",
        input.material?.trim() || null,
        input.thickness?.trim() || "medium",
        input.silhouette?.trim() || "regular",
        input.fit?.trim() || "regular",
        JSON.stringify(input.season ?? []),
        JSON.stringify(input.styleTags ?? []),
        input.formality?.trim() || "medium",
        input.temperatureMin ?? null,
        input.temperatureMax ?? null,
        input.rainSuitability ?? null,
        input.groupCode?.trim() || null,
        input.imageUrl?.trim() || null,
        input.available === false ? 0 : 1,
        input.notes?.trim() || null,
        now,
        id,
      )
      .run();
  } else {
    await d1
      .prepare(`
        INSERT INTO garments (
          id, name, type, category, sleeve_type, primary_color, secondary_color,
          pattern, material, thickness, silhouette, fit, season, style_tags,
          formality, temperature_min, temperature_max, rain_suitability,
          group_code, image_url, available, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .bind(
        id,
        name,
        input.type,
        category,
        input.sleeveType,
        primaryColor,
        input.secondaryColor?.trim().toLowerCase() || null,
        input.pattern?.trim() || "solid",
        input.material?.trim() || null,
        input.thickness?.trim() || "medium",
        input.silhouette?.trim() || "regular",
        input.fit?.trim() || "regular",
        JSON.stringify(input.season ?? []),
        JSON.stringify(input.styleTags ?? []),
        input.formality?.trim() || "medium",
        input.temperatureMin ?? null,
        input.temperatureMax ?? null,
        input.rainSuitability ?? null,
        input.groupCode?.trim() || null,
        input.imageUrl?.trim() || null,
        input.available === false ? 0 : 1,
        input.notes?.trim() || null,
        now,
        now,
      )
      .run();
  }

  const row = await d1
    .prepare("SELECT * FROM garments WHERE id = ?")
    .bind(id)
    .first<GarmentRow>();
  if (!row) throw new Error("衣類を保存できませんでした。");
  return mapGarment(row);
}

export async function saveHistory(input: {
  date: string;
  topId: string;
  bottomId: string;
  context: Condition;
  recommendationRank?: number | null;
  weather?: WeatherSnapshot | null;
}): Promise<OutfitHistory> {
  await ensureDatabase();
  const d1 = getD1();
  const now = new Date().toISOString();
  const id = `HIS_${crypto.randomUUID()}`;
  await d1
    .prepare(`
      INSERT INTO outfit_history (
        id, date, top_id, bottom_id, context, weather_snapshot,
        temperature_high, temperature_low, humidity, recommendation_rank,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(date) DO UPDATE SET
        top_id = excluded.top_id,
        bottom_id = excluded.bottom_id,
        context = excluded.context,
        weather_snapshot = excluded.weather_snapshot,
        temperature_high = excluded.temperature_high,
        temperature_low = excluded.temperature_low,
        humidity = excluded.humidity,
        recommendation_rank = excluded.recommendation_rank,
        updated_at = excluded.updated_at
    `)
    .bind(
      id,
      input.date,
      input.topId,
      input.bottomId,
      input.context,
      input.weather ? JSON.stringify(input.weather) : null,
      input.weather ? Math.round(input.weather.maxTemperature) : null,
      input.weather ? Math.round(input.weather.minTemperature) : null,
      input.weather ? Math.round(input.weather.humidity) : null,
      input.recommendationRank ?? null,
      now,
      now,
    )
    .run();

  const row = await d1
    .prepare("SELECT * FROM outfit_history WHERE date = ?")
    .bind(input.date)
    .first<HistoryRow>();
  if (!row) throw new Error("着用履歴を保存できませんでした。");
  return mapHistory(row);
}

export async function deleteHistory(id: string): Promise<void> {
  await ensureDatabase();
  await getD1().prepare("DELETE FROM outfit_history WHERE id = ?").bind(id).run();
}
