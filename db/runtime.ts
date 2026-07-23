import { getD1 } from "./index";
import { seedGarments } from "./seed";

let initialization: Promise<void> | null = null;

const createGarmentsSql = `
  CREATE TABLE IF NOT EXISTS garments (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('top', 'bottom')),
    category TEXT NOT NULL,
    sleeve_type TEXT NOT NULL DEFAULT 'none',
    primary_color TEXT NOT NULL,
    secondary_color TEXT,
    pattern TEXT NOT NULL DEFAULT 'solid',
    material TEXT,
    thickness TEXT NOT NULL DEFAULT 'medium',
    silhouette TEXT NOT NULL DEFAULT 'regular',
    fit TEXT NOT NULL DEFAULT 'regular',
    season TEXT NOT NULL DEFAULT '[]',
    style_tags TEXT NOT NULL DEFAULT '[]',
    formality TEXT NOT NULL DEFAULT 'medium',
    temperature_min INTEGER,
    temperature_max INTEGER,
    rain_suitability INTEGER,
    group_code TEXT,
    image_url TEXT,
    available INTEGER NOT NULL DEFAULT 1,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`;

const createHistorySql = `
  CREATE TABLE IF NOT EXISTS outfit_history (
    id TEXT PRIMARY KEY NOT NULL,
    date TEXT NOT NULL UNIQUE,
    top_id TEXT NOT NULL REFERENCES garments(id),
    bottom_id TEXT NOT NULL REFERENCES garments(id),
    context TEXT NOT NULL DEFAULT 'auto',
    weather_snapshot TEXT,
    temperature_high INTEGER,
    temperature_low INTEGER,
    humidity INTEGER,
    recommendation_rank INTEGER,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`;

const createSettingsSql = `
  CREATE TABLE IF NOT EXISTS app_settings (
    id TEXT PRIMARY KEY NOT NULL,
    location_name TEXT NOT NULL,
    admin1 TEXT,
    country TEXT NOT NULL DEFAULT '日本',
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    timezone TEXT NOT NULL DEFAULT 'Asia/Tokyo',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`;

async function initialize() {
  const d1 = getD1();
  await d1.batch([
    d1.prepare(createGarmentsSql),
    d1.prepare(createHistorySql),
    d1.prepare(createSettingsSql),
    d1.prepare(
      "CREATE INDEX IF NOT EXISTS garments_type_available_idx ON garments(type, available)",
    ),
    d1.prepare(
      "CREATE INDEX IF NOT EXISTS garments_category_idx ON garments(category)",
    ),
    d1.prepare(
      "CREATE INDEX IF NOT EXISTS outfit_history_date_idx ON outfit_history(date)",
    ),
    d1.prepare(
      "CREATE INDEX IF NOT EXISTS outfit_history_top_idx ON outfit_history(top_id)",
    ),
  ]);

  const now = new Date().toISOString();
  await d1
    .prepare(`
      INSERT OR IGNORE INTO app_settings (
        id, location_name, admin1, country, latitude, longitude, timezone, created_at, updated_at
      ) VALUES ('default', '東京都', '東京都', '日本', 35.6762, 139.6503, 'Asia/Tokyo', ?, ?)
    `)
    .bind(now, now)
    .run();

  const countRow = await d1
    .prepare("SELECT COUNT(*) AS count FROM garments")
    .first<{ count: number }>();

  if (Number(countRow?.count ?? 0) > 0) return;

  const insertSql = `
    INSERT OR IGNORE INTO garments (
      id, name, type, category, sleeve_type, primary_color, secondary_color,
      pattern, material, thickness, silhouette, fit, season, style_tags,
      formality, temperature_min, temperature_max, rain_suitability,
      group_code, image_url, available, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;

  await d1.batch(
    seedGarments.map((item) =>
      d1.prepare(insertSql).bind(
        item.id,
        item.name,
        item.type,
        item.category,
        item.sleeveType,
        item.primaryColor,
        item.secondaryColor ?? null,
        item.pattern ?? "solid",
        item.material ?? null,
        item.thickness ?? "medium",
        item.silhouette ?? "regular",
        item.fit ?? "regular",
        JSON.stringify(item.season ?? []),
        JSON.stringify(item.styleTags ?? []),
        item.formality ?? "medium",
        item.temperatureMin ?? null,
        item.temperatureMax ?? null,
        item.rainSuitability ?? null,
        item.groupCode ?? null,
        item.imageUrl ?? null,
        item.available === false ? 0 : 1,
        item.notes ?? null,
        now,
        now,
      ),
    ),
  );
}

export async function ensureDatabase() {
  initialization ??= initialize().catch((error) => {
    initialization = null;
    throw error;
  });
  await initialization;
}
