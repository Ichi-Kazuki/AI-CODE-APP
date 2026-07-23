import assert from "node:assert/strict";
import test from "node:test";
import {
  AI_FALLBACK_NOTICE,
  applyAIRankingOrFallback,
  buildAIRankingRequest,
} from "../lib/ai-ranking.ts";
import {
  buildRecommendationPlan,
  recommendFromPlan,
} from "../lib/recommendations.ts";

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

function history(id, date, topId) {
  return {
    id,
    date,
    topId,
    bottomId: "BOTTOM",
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
  name: "UNIQLO U 09 BLACK タックワイドパンツ",
  type: "bottom",
  category: "wide_slacks",
  sleeveType: "none",
  primaryColor: "black",
  material: "unknown",
  thickness: "unknown",
  silhouette: "wide",
  fit: "wide",
  styleTags: ["korean", "clean", "minimal"],
});

const weather = {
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

function testPlan() {
  const allowed = Array.from({ length: 6 }, (_, index) =>
    garment(`ALLOWED_${index + 1}`, {
      primaryColor: index % 2 === 0 ? "white" : "gray",
    }),
  );
  const unavailable = garment("UNAVAILABLE", { available: false });
  const wrongCondition = garment("LONG_TOP", {
    category: "long_sleeve_shirt",
    sleeveType: "long",
  });
  const recent = allowed[5];
  const histories = [
    history("RECENT", "2026-07-20", recent.id),
    history("OLD", "2026-05-01", allowed[0].id),
  ];

  return buildRecommendationPlan({
    garments: [bottom, ...allowed, unavailable, wrongCondition],
    history: histories,
    bottom,
    condition: "short",
    today: "2026-07-23",
    weather,
  });
}

function aiInput(plan) {
  return {
    plan,
    bottom,
    condition: "short",
    today: "2026-07-23",
    weather,
  };
}

function validRankings(plan) {
  return plan.candidates.slice(0, 5).map((candidate, index) => ({
    candidate_id: candidate.garment.id,
    score: 94 - index * 3,
    reason: `${candidate.garment.name}は色とシルエットが今日の条件に合う。`,
    selection_type: index < 3 ? "best" : "discovery",
  }));
}

test("AIへ渡すのは決定論的ルールで許可された候補だけ", () => {
  const plan = testPlan();
  const request = buildAIRankingRequest(aiInput(plan));
  const context = JSON.parse(request.input);
  const ids = context.candidates.map((candidate) => candidate.candidate_id);
  const schemaIds =
    request.text.format.schema.properties.rankings.items.properties.candidate_id.enum;

  assert.equal(plan.candidates.length, 5);
  assert.ok(!ids.includes("UNAVAILABLE"));
  assert.ok(!ids.includes("LONG_TOP"));
  assert.ok(!ids.includes("ALLOWED_6"));
  assert.deepEqual(new Set(schemaIds), new Set(ids));
  assert.equal(context.selected_bottom.name, bottom.name);
  assert.equal(context.weather.humidity, 78);
  assert.equal(context.user_condition, "short");
  assert.ok(context.candidates.every((candidate) => "wear_count_last_30_days" in candidate));
});

test("構造化された候補IDだけでAI順位・点数・理由を採用する", async () => {
  const plan = testPlan();
  const fallback = recommendFromPlan(plan);
  let capturedBody = "";
  let capturedAuthorization = "";
  const rankings = validRankings(plan);
  const result = await applyAIRankingOrFallback(
    aiInput(plan),
    {
      apiKey: "test-secret",
      model: "gpt-5.6-sol",
      fetchImpl: async (_url, init) => {
        capturedBody = String(init?.body ?? "");
        capturedAuthorization = String(
          new Headers(init?.headers).get("authorization") ?? "",
        );
        return new Response(JSON.stringify({
          output: [{
            type: "message",
            content: [{
              type: "output_text",
              text: JSON.stringify({ rankings }),
            }],
          }],
        }), { status: 200 });
      },
    },
    fallback,
  );

  assert.equal(result.rankingSource, "ai");
  assert.equal(result.aiModel, "gpt-5.6-sol");
  assert.equal(result.aiWarning, null);
  assert.deepEqual(
    result.recommendations.map((item) => item.garment.id),
    rankings.map((item) => item.candidate_id),
  );
  assert.deepEqual(
    result.recommendations.map((item) => item.selectionType),
    ["best", "best", "best", "discovery", "discovery"],
  );
  assert.equal(capturedAuthorization, "Bearer test-secret");
  assert.ok(!capturedBody.includes("test-secret"));
});

test("未登録IDを含むAI応答は破棄してルール順位へ戻す", async () => {
  const plan = testPlan();
  const fallback = recommendFromPlan(plan);
  const invalidRankings = validRankings(plan).slice(0, 3);
  invalidRankings[0] = {
    ...invalidRankings[0],
    candidate_id: "INVENTED_GARMENT",
  };
  const result = await applyAIRankingOrFallback(
    aiInput(plan),
    {
      apiKey: "test-secret",
      fetchImpl: async () =>
        new Response(JSON.stringify({
          output_text: JSON.stringify({ rankings: invalidRankings }),
        }), { status: 200 }),
    },
    fallback,
  );

  assert.equal(result.rankingSource, "rules");
  assert.equal(result.aiWarning, AI_FALLBACK_NOTICE);
  assert.deepEqual(result.recommendations, fallback.recommendations);
  assert.ok(result.notices.includes(AI_FALLBACK_NOTICE));
});

test("API未設定・通信失敗でも既存の提案を継続する", async () => {
  const plan = testPlan();
  const fallback = recommendFromPlan(plan);
  const missingKey = await applyAIRankingOrFallback(
    aiInput(plan),
    { apiKey: "" },
    fallback,
  );
  const failedRequest = await applyAIRankingOrFallback(
    aiInput(plan),
    {
      apiKey: "test-secret",
      fetchImpl: async () => new Response("service unavailable", { status: 503 }),
    },
    fallback,
  );

  for (const result of [missingKey, failedRequest]) {
    assert.equal(result.rankingSource, "rules");
    assert.equal(result.recommendations.length, 5);
    assert.equal(result.aiWarning, AI_FALLBACK_NOTICE);
  }
});
