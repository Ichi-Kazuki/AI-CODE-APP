import assert from "node:assert/strict";
import test from "node:test";
import { canonicalBottomGarments } from "../db/seed.ts";
import {
  bottomSeasonWarning,
  isGarmentEligibleForSeason,
  recommendTops,
} from "../lib/recommendations.ts";

const allSeasons = ["spring", "summer", "autumn", "winter"];
const targetNames = [
  "UNIQLO U 09 BLACK タックワイドパンツ",
  "UNIQLO:C 09 BLACK ワイドフィットカーゴパンツ",
];
const expectedNames = [
  "UNIQLO U 09 BLACK タックワイドパンツ",
  "UNIQLO 68 BLUE ワイドテーパードジーンズ",
  "UNIQLO 09 BLACK ワイドテーパードジーンズ",
  "UNIQLO U 09 BLACK ワイドフィットチノ",
  "UNIQLO JWA 64 BLUE ストレートジーンズ",
  "UNIQLO JWA 07 GLAY ストレートジーンズ",
  "UNIQLO 02 LIGHT GLAY ワイドストレートジーンズ",
  "UNIQLO:C 09 BLACK ワイドフィットカーゴパンツ",
  "Hanse ライトブルーのジーンズ",
  "Levi’s 505 インディゴブルー",
];
const now = "2026-07-23T00:00:00.000Z";

function asGarment(item) {
  return {
    id: item.id,
    name: item.name,
    type: item.type,
    category: item.category,
    sleeveType: item.sleeveType,
    primaryColor: item.primaryColor,
    secondaryColor: null,
    pattern: "solid",
    material: null,
    thickness: "medium",
    silhouette: "regular",
    fit: "regular",
    season: [],
    styleTags: [],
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
    ...item,
  };
}

function top(id, primaryColor, styleTags) {
  return asGarment({
    id,
    name: id,
    type: "top",
    category: "long_sleeve_shirt",
    sleeveType: "long",
    primaryColor,
    silhouette: "regular",
    fit: "regular",
    season: allSeasons,
    styleTags,
  });
}

test("正規ボトムス10本が一意な実物レコードとして定義されている", () => {
  assert.equal(canonicalBottomGarments.length, 10);
  assert.deepEqual(
    new Set(canonicalBottomGarments.map((item) => item.name)),
    new Set(expectedNames),
  );
  assert.equal(
    new Set(canonicalBottomGarments.map((item) => item.id)).size,
    canonicalBottomGarments.length,
  );
  assert.equal(
    new Set(
      canonicalBottomGarments.map((item) =>
        item.name.normalize("NFKC").replace(/[’‘`´]/g, "'").toLowerCase(),
      ),
    ).size,
    canonicalBottomGarments.length,
  );
});

test("指定2本は冬の通常候補から外れ、春夏秋には通常候補になる", () => {
  const targets = canonicalBottomGarments
    .filter((item) => targetNames.includes(item.name))
    .map(asGarment);
  assert.equal(targets.length, 2);

  for (const item of targets) {
    assert.deepEqual(item.season, ["spring", "summer", "autumn"]);
    assert.equal(isGarmentEligibleForSeason(item, "winter"), false);
    assert.equal(isGarmentEligibleForSeason(item, "spring"), true);
    assert.equal(isGarmentEligibleForSeason(item, "summer"), true);
    assert.equal(isGarmentEligibleForSeason(item, "autumn"), true);
  }
});

test("その他8本の四季設定には影響がない", () => {
  const others = canonicalBottomGarments.filter(
    (item) => !targetNames.includes(item.name),
  );
  assert.equal(others.length, 8);
  assert.ok(others.every((item) => allSeasons.every((season) => item.season?.includes(season))));
});

test("冬季対象外のボトムスも手動選択なら警告付きで提案を続けられる", () => {
  const bottom = asGarment(
    canonicalBottomGarments.find((item) => item.name === targetNames[0]),
  );
  const tops = Array.from({ length: 5 }, (_, index) =>
    top(`WINTER_TOP_${index + 1}`, index % 2 === 0 ? "white" : "black", [
      "clean",
      "korean",
    ]),
  );
  const result = recommendTops({
    garments: [bottom, ...tops],
    history: [],
    bottom,
    condition: "auto",
    today: "2026-01-15",
  });

  const warning = "このボトムスは冬は寒く感じやすいため、通常はおすすめ対象外です。";
  assert.equal(bottomSeasonWarning(bottom, "winter"), warning);
  assert.ok(result.notices.includes(warning));
  assert.equal(result.recommendations.length, 5);
});

test("通常候補数は春夏秋10本、冬8本になる", () => {
  const bottoms = canonicalBottomGarments.map(asGarment);
  for (const season of ["spring", "summer", "autumn"]) {
    assert.equal(
      bottoms.filter((item) => isGarmentEligibleForSeason(item, season)).length,
      10,
    );
  }
  assert.equal(
    bottoms.filter((item) => isGarmentEligibleForSeason(item, "winter")).length,
    8,
  );
});

test("選択したボトムスの色・シルエット・スタイルでトップス順位が変わる", () => {
  const cargo = asGarment(
    canonicalBottomGarments.find((item) => item.id === "BOTTOM_008"),
  );
  const blueJeans = asGarment(
    canonicalBottomGarments.find((item) => item.id === "BOTTOM_005"),
  );
  const streetTop = top("STREET_TOP", "burgundy", [
    "korean",
    "street",
    "casual",
    "trendy",
  ]);
  const cleanTop = top("CLEAN_TOP", "white", [
    "clean",
    "classic",
    "smart_casual",
  ]);

  const cargoResult = recommendTops({
    garments: [cargo, streetTop, cleanTop],
    history: [],
    bottom: cargo,
    condition: "auto",
    today: "2026-07-23",
    limit: 2,
  });
  const jeansResult = recommendTops({
    garments: [blueJeans, streetTop, cleanTop],
    history: [],
    bottom: blueJeans,
    condition: "auto",
    today: "2026-07-23",
    limit: 2,
  });

  assert.equal(cargoResult.recommendations[0].garment.id, "STREET_TOP");
  assert.equal(jeansResult.recommendations[0].garment.id, "CLEAN_TOP");
});

