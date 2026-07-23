import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const garments = sqliteTable(
  "garments",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    type: text("type", { enum: ["top", "bottom"] }).notNull(),
    category: text("category").notNull(),
    sleeveType: text("sleeve_type").notNull().default("none"),
    primaryColor: text("primary_color").notNull(),
    secondaryColor: text("secondary_color"),
    pattern: text("pattern").notNull().default("solid"),
    material: text("material"),
    thickness: text("thickness").notNull().default("medium"),
    silhouette: text("silhouette").notNull().default("regular"),
    fit: text("fit").notNull().default("regular"),
    season: text("season").notNull().default("[]"),
    styleTags: text("style_tags").notNull().default("[]"),
    formality: text("formality").notNull().default("medium"),
    temperatureMin: integer("temperature_min"),
    temperatureMax: integer("temperature_max"),
    rainSuitability: integer("rain_suitability"),
    groupCode: text("group_code"),
    imageUrl: text("image_url"),
    available: integer("available", { mode: "boolean" }).notNull().default(true),
    notes: text("notes"),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
    updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    index("garments_type_available_idx").on(table.type, table.available),
    index("garments_category_idx").on(table.category),
  ],
);

export const outfitHistory = sqliteTable(
  "outfit_history",
  {
    id: text("id").primaryKey(),
    date: text("date").notNull().unique(),
    topId: text("top_id")
      .notNull()
      .references(() => garments.id),
    bottomId: text("bottom_id")
      .notNull()
      .references(() => garments.id),
    context: text("context").notNull().default("auto"),
    weatherSnapshot: text("weather_snapshot"),
    temperatureHigh: integer("temperature_high"),
    temperatureLow: integer("temperature_low"),
    humidity: integer("humidity"),
    recommendationRank: integer("recommendation_rank"),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
    updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    index("outfit_history_date_idx").on(table.date),
    index("outfit_history_top_idx").on(table.topId),
  ],
);

export const appSettings = sqliteTable("app_settings", {
  id: text("id").primaryKey(),
  locationName: text("location_name").notNull(),
  admin1: text("admin1"),
  country: text("country").notNull().default("日本"),
  latitude: real("latitude").notNull(),
  longitude: real("longitude").notNull(),
  timezone: text("timezone").notNull().default("Asia/Tokyo"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const appMigrations = sqliteTable("app_migrations", {
  id: text("id").primaryKey(),
  appliedAt: text("applied_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});
