import assert from "node:assert/strict";
import test from "node:test";
import { recommendTops } from "../lib/recommendations.ts";

const now = "2026-07-23T00:00:00.000Z";

function garment(id, overrides = {}) {
  return {
    id,
    name: id,
    type: "top",
    category: "short_sleeve_tshirt",
    sleeveType: "short",
    primaryColor: "white",
    secondaryColor: null,
    pattern: "solid",
    material: "cotton",
    thickness: "thin",
    silhouette: "regular",
    fit: "regular",
    season: ["summer"],
    styleTags: ["korean", "clean"],
    formality: "medium",
    temperatureMin: null,
    temperatureMax: null,
    rainSuitability: null,
    groupCode: null,
    imageUrl: null,
    available: true,
    notes: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function history(id, date, topId, bottomId = "BOTTOM") {
  return {
    id,
    date,
    topId,
    bottomId,
    context: "auto",
    weatherSnapshot: null,
    temperatureHigh: null,
    temperatureLow: null,
    humidity: null,
    recommendationRank: null,
    createdAt: now,
    updatedAt: now,
  };
}

const bottom = garment("BOTTOM", {
  type: "bottom",
  category: "slacks",
  sleeveType: "none",
  primaryColor: "black",
  silhouette: "wide",
  styleTags: ["korean", "clean", "minimal"],
});

const hotWeather = {
  locationName: "東京都",
  observedAt: "2026-07-23T09:00",
  weatherCode: 1,
  weatherLabel: "晴れ",
  currentTemperature: 31,
  maxTemperature: 35,
  minTemperature: 26,
  humidity: 78,
  currentPrecipitation: 0,
  precipitationSum: 0,
  precipitationProbability: 10,
};

test("10日以内に着たトップスを通常候補から除外する", () => {
  const tops = Array.from({ length: 7 }, (_, index) => garment(`TOP_${index + 1}`));
  const result = recommendTops({
    garments: [bottom, ...tops],
    history: [history("H1", "2026-07-18", "TOP_1")],
    bottom,
    condition: "auto",
    today: "2026-07-23",
  });

  assert.equal(result.recommendations.length, 5);
  assert.ok(!result.recommendations.some((item) => item.garment.id === "TOP_1"));
  assert.ok(result.recommendations.every((item) => item.exceptionReason === null));
});

test("昨日と同じカテゴリを避ける", () => {
  const yesterdayShirt = garment("YESTERDAY", {
    category: "long_sleeve_shirt",
    sleeveType: "long",
  });
  const otherShirt = garment("SAME_CATEGORY", {
    category: "long_sleeve_shirt",
    sleeveType: "long",
  });
  const alternatives = Array.from({ length: 5 }, (_, index) =>
    garment(`ALT_${index}`, { category: "long_sleeve_tshirt", sleeveType: "long" }),
  );
  const result = recommendTops({
    garments: [bottom, yesterdayShirt, otherShirt, ...alternatives],
    history: [history("H1", "2026-07-22", "YESTERDAY")],
    bottom,
    condition: "long",
    today: "2026-07-23",
  });

  assert.ok(!result.recommendations.some((item) => item.garment.id === "SAME_CATEGORY"));
});

test("長袖シャツの明示指定は前日カテゴリ回避より優先する", () => {
  const yesterdayShirt = garment("YESTERDAY", {
    category: "long_sleeve_shirt",
    sleeveType: "long",
  });
  const shirts = Array.from({ length: 5 }, (_, index) =>
    garment(`SHIRT_${index}`, { category: "long_sleeve_shirt", sleeveType: "long" }),
  );
  const result = recommendTops({
    garments: [bottom, yesterdayShirt, ...shirts],
    history: [history("H1", "2026-07-22", "YESTERDAY")],
    bottom,
    condition: "long_sleeve_shirt",
    today: "2026-07-23",
  });

  assert.equal(result.recommendations.length, 5);
  assert.ok(result.recommendations.every((item) => item.garment.category === "long_sleeve_shirt"));
});

test("候補不足時だけ10日ルールを緩和し例外を明示する", () => {
  const tops = Array.from({ length: 3 }, (_, index) => garment(`RECENT_${index}`));
  const result = recommendTops({
    garments: [bottom, ...tops],
    history: tops.map((top, index) => history(`H${index}`, `2026-07-${20 - index}`, top.id)),
    bottom,
    condition: "auto",
    today: "2026-07-23",
  });

  assert.equal(result.recommendations.length, 3);
  assert.ok(result.recommendations.every((item) => item.exceptionReason?.includes("10日ルール")));
  assert.ok(result.notices.some((notice) => notice.includes("10日ルール")));
});

test("暑く湿度が高い日は薄手の半袖を天候点で優先する", () => {
  const coolTop = garment("COOL_TOP", {
    sleeveType: "short",
    thickness: "thin",
    material: "linen",
  });
  const warmTop = garment("WARM_TOP", {
    category: "sweatshirt",
    sleeveType: "long",
    thickness: "thick",
    material: "cotton",
  });
  const result = recommendTops({
    garments: [bottom, warmTop, coolTop],
    history: [],
    bottom,
    condition: "auto",
    today: "2026-07-23",
    weather: hotWeather,
  });

  assert.equal(result.recommendations[0].garment.id, "COOL_TOP");
  assert.equal(result.recommendations[0].breakdown.weather, 15);
  assert.ok(
    result.recommendations[0].breakdown.weather >
      result.recommendations[1].breakdown.weather,
  );
});

test("天気がない場合も中立点でコーデ提案を継続する", () => {
  const result = recommendTops({
    garments: [bottom, garment("TOP_1")],
    history: [],
    bottom,
    condition: "auto",
    today: "2026-07-23",
    weather: null,
  });

  assert.equal(result.recommendations.length, 1);
  assert.equal(result.recommendations[0].breakdown.weather, 12);
  assert.equal(result.weather, null);
});

test("真夏日に長袖を明示指定した場合は注意を表示する", () => {
  const result = recommendTops({
    garments: [
      bottom,
      garment("LONG_TOP", {
        category: "long_sleeve_tshirt",
        sleeveType: "long",
      }),
    ],
    history: [],
    bottom,
    condition: "long",
    today: "2026-07-23",
    weather: hotWeather,
  });

  assert.ok(result.notices.some((notice) => notice.includes("長袖は暑く感じる")));
});
