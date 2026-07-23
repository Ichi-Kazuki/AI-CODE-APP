import assert from "node:assert/strict";
import test from "node:test";
import {
  canonicalTopGarments,
  newWinterGarments,
  summerWardrobe,
  winterWardrobe,
} from "../db/seed.ts";
import {
  isGarmentEligibleForSeason,
  recommendTops,
} from "../lib/recommendations.ts";

const expectedSummerNames = [
  "GU ボクシーT 09 BLACK",
  "GU ボクシーT 07 GLAY",
  "GU ボクシーT 03 GLAY",
  "GU ボクシーT 00 WHITE",
  "UNIQLO U クルーネックT 09 BLACK",
  "UNIQLO U クルーネックT 07 GLAY",
  "UNIQLO U クルーネックT 00 WHITE",
  "UNIQLO U クルーネックT 67 BLUE",
  "UNIQLO コットンリネンシャツ 69 NAVY",
  "UNIQLO:C ブロードオーバーサイズシャツ（半袖）/ストライプ 62 BLUE",
  "UNIQLO:C ブロードオーバーサイズシャツ（半袖）00 WHITE",
  "無印 洗いざらし鹿の子編み半袖ポロシャツ 黒",
  "無印 洗いざらし鹿の子編み半袖ポロシャツ ダークネイビー",
  "UNIQLO 64 BLUE オックスフォードシャツ",
  "UNIQLO 01 OFF WHITE オックスフォードシャツ",
  "UNIQLO JWA(2024) 64 BLUE ブロードシャツ",
  "UNIQLO:C 62 BLUE ブロードオーバーサイズシャツ/ストライプ",
  "UNIQLO:C 30 NATURAL ブロードオーバーサイズシャツ/ストライプ",
  "UNIQLO ライトブルーのストライプ柄のボタンダウンシャツ",
  "無印 ブルーストライプ 洗いざらしブロード長袖シャツ",
  "GU 00 WHITE ヘビーウェイトクルーネックT（長袖）",
  "GU 09 BLACK ヘビーウェイトクルーネックT（長袖）",
];

const expectedWinterNewNames = [
  "UNIQLO 69 NAVY メリノニットポロセーター",
  "UNIQLO 09 BLACK メリノニットポロセーター",
  "UNIQLO 09 BLACK メリノクルーネックセーター",
  "UNIQLO 07 GLAY メリノクルーネックセーター",
  "UNIQLO 09 BLACK スウェットシャツ",
  "GU 09 BLACK コーデュロイジップアップシャツジャケット",
  "UNIQLO 01 OFF WHITE フランネルプルオーバー（長袖）",
];

const expectedAllSeasonShirts = [
  "UNIQLO 64 BLUE オックスフォードシャツ",
  "UNIQLO 01 OFF WHITE オックスフォードシャツ",
  "UNIQLO JWA(2024) 64 BLUE ブロードシャツ",
  "UNIQLO:C 62 BLUE ブロードオーバーサイズシャツ/ストライプ",
  "UNIQLO:C 30 NATURAL ブロードオーバーサイズシャツ/ストライプ",
  "UNIQLO ライトブルーのストライプ柄のボタンダウンシャツ",
  "無印 ブルーストライプ 洗いざらしブロード長袖シャツ",
];

const expectedGrF = [
  "GU 00 WHITE ヘビーウェイトクルーネックT（長袖）",
  "GU 09 BLACK ヘビーウェイトクルーネックT（長袖）",
];

const now = "2026-07-23T00:00:00.000Z";
const bottom = {
  id: "BOTTOM",
  name: "黒ワイドスラックス",
  type: "bottom",
  category: "slacks",
  sleeveType: "none",
  primaryColor: "black",
  secondaryColor: null,
  pattern: "solid",
  material: "polyester",
  thickness: "medium",
  silhouette: "wide",
  fit: "relaxed",
  season: ["spring", "summer", "autumn", "winter"],
  styleTags: ["korean", "clean", "minimal"],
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
};

function asGarment(item) {
  return {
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

function history(date, topId) {
  return {
    id: `H-${date}`,
    date,
    topId,
    bottomId: bottom.id,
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

test("既存夏服22着を正規データとしてすべて保持する", () => {
  assert.equal(summerWardrobe.length, 22);
  assert.deepEqual(
    new Set(summerWardrobe.map((item) => item.name)),
    new Set(expectedSummerNames),
  );
});

test("長袖シャツ7着は四季属性を持ち夏にも候補になる", () => {
  const shirts = summerWardrobe.filter((item) =>
    expectedAllSeasonShirts.includes(item.name),
  );
  assert.equal(shirts.length, 7);
  assert.ok(
    shirts.every(
      (item) =>
        item.category === "long_sleeve_shirt" &&
        ["spring", "summer", "autumn", "winter"].every((season) =>
          item.season.includes(season),
        ),
    ),
  );

  const result = recommendTops({
    garments: [bottom, ...shirts.map(asGarment)],
    history: [],
    bottom,
    condition: "long_sleeve_shirt",
    today: "2026-07-23",
    limit: 7,
  });
  assert.deepEqual(
    new Set(result.recommendations.map((item) => item.garment.name)),
    new Set(expectedAllSeasonShirts),
  );
});

test("Gr-Fの長袖Tシャツ2着は夏に候補にならない", () => {
  const grF = summerWardrobe.filter((item) => expectedGrF.includes(item.name));
  assert.equal(grF.length, 2);
  assert.ok(grF.every((item) => !item.season.includes("summer")));
  assert.ok(grF.every((item) => !isGarmentEligibleForSeason(asGarment(item), "summer")));
});

test("冬服の新規登録は指定された7着だけ", () => {
  assert.equal(newWinterGarments.length, 7);
  assert.deepEqual(
    new Set(newWinterGarments.map((item) => item.name)),
    new Set(expectedWinterNewNames),
  );
  assert.ok(newWinterGarments.every((item) => !item.season.includes("summer")));
  assert.equal(winterWardrobe.length, 16);
});

test("同一実物の名前とIDに重複がなく冬16着も一意である", () => {
  const names = canonicalTopGarments.map((item) => item.name);
  const ids = canonicalTopGarments.map((item) => item.id);
  const winterNames = winterWardrobe.map((item) => item.name);
  assert.equal(new Set(names).size, names.length);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(winterNames).size, 16);
  assert.equal(canonicalTopGarments.length, 29);
});

test("同じIDの10日ルールは夏から秋へ季節をまたいでも維持される", () => {
  const sharedItem = asGarment(
    summerWardrobe.find(
      (item) => item.name === "UNIQLO 64 BLUE オックスフォードシャツ",
    ),
  );
  const alternatives = summerWardrobe
    .filter(
      (item) =>
        item.id !== sharedItem.id &&
        item.season.includes("autumn") &&
        item.category === "short_sleeve_tshirt",
    )
    .slice(0, 6)
    .map(asGarment);

  const result = recommendTops({
    garments: [bottom, sharedItem, ...alternatives],
    history: [history("2026-08-30", sharedItem.id)],
    bottom,
    condition: "auto",
    today: "2026-09-03",
  });

  assert.ok(
    !result.recommendations.some((item) => item.garment.id === sharedItem.id),
  );
  assert.equal(
    winterWardrobe.filter((item) => item.name === sharedItem.name)[0].id,
    sharedItem.id,
  );
});
