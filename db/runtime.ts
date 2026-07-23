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

async function initialize() {
  const d1 = getD1();
  await d1.batch([
    d1.prepare(createGarmentsSql),
    d1.prepare(createHistorySql),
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

  const countRow = await d1
    .prepare("SELECT COUNT(*) AS count FROM garments")
    .first<{ count: number }>();

  if (Number(countRow?.count ?? 0) > 0) return;

  const now = new Date().toISOString();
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
