import type {
  RecommendationCandidate,
  RecommendationPlan,
} from "./recommendations.ts";
import type {
  Condition,
  Garment,
  Recommendation,
  RecommendationResult,
  WeatherSnapshot,
} from "./types.ts";

export const DEFAULT_AI_RANKING_MODEL = "gpt-5.6-sol";
export const AI_FALLBACK_NOTICE =
  "AI評価を利用できなかったため、ルールベースの順位で表示しています。";

interface AIRankingInput {
  plan: RecommendationPlan;
  bottom: Garment;
  condition: Condition;
  today: string;
  weather: WeatherSnapshot | null;
  tpo?: string | null;
}

interface AIRankingConfig {
  apiKey: string;
  model?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

interface AIRankingItem {
  candidate_id: string;
  score: number;
  reason: string;
  selection_type: "best" | "discovery";
}

interface AIRankingPayload {
  rankings: AIRankingItem[];
}

function isDiscoveryEligible(candidate: RecommendationCandidate) {
  return (
    candidate.lastWornDate === null ||
    candidate.recentWearCount30Days <= 1
  );
}

function responseSchema(candidateIds: string[]) {
  return {
    type: "object",
    additionalProperties: false,
    required: ["rankings"],
    properties: {
      rankings: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["candidate_id", "score", "reason", "selection_type"],
          properties: {
            candidate_id: {
              type: "string",
              enum: candidateIds,
            },
            score: {
              type: "integer",
            },
            reason: {
              type: "string",
            },
            selection_type: {
              type: "string",
              enum: ["best", "discovery"],
            },
          },
        },
      },
    },
  };
}

export function buildAIRankingRequest(
  input: AIRankingInput,
  model = DEFAULT_AI_RANKING_MODEL,
) {
  const candidates = input.plan.candidates.map((candidate) => ({
    candidate_id: candidate.garment.id,
    name: candidate.garment.name,
    category: candidate.garment.category,
    primary_color: candidate.garment.primaryColor,
    secondary_color: candidate.garment.secondaryColor,
    sleeve_type: candidate.garment.sleeveType,
    thickness: candidate.garment.thickness,
    silhouette: candidate.garment.silhouette,
    fit: candidate.garment.fit,
    material: candidate.garment.material,
    season: candidate.garment.season,
    style_tags: candidate.garment.styleTags,
    formality: candidate.garment.formality,
    last_worn_date: candidate.lastWornDate,
    wear_count_last_30_days: candidate.recentWearCount30Days,
    discovery_eligible: isDiscoveryEligible(candidate),
    deterministic_exception: candidate.exceptionReason,
  }));

  const context = {
    date: input.today,
    user_preferences: [
      "メンズ韓国系",
      "清潔感",
      "大人っぽさ",
      "今っぽさ",
      "全体のシルエットがきれいにまとまること",
    ],
    selected_bottom: {
      id: input.bottom.id,
      name: input.bottom.name,
      color: input.bottom.primaryColor,
      secondary_color: input.bottom.secondaryColor,
      silhouette: input.bottom.silhouette,
      fit: input.bottom.fit,
      material: input.bottom.material,
      style_tags: input.bottom.styleTags,
    },
    weather: input.weather
      ? {
          condition: input.weather.weatherLabel,
          current_temperature: input.weather.currentTemperature,
          max_temperature: input.weather.maxTemperature,
          min_temperature: input.weather.minTemperature,
          humidity: input.weather.humidity,
          current_precipitation: input.weather.currentPrecipitation,
          precipitation_sum: input.weather.precipitationSum,
          precipitation_probability: input.weather.precipitationProbability,
        }
      : null,
    user_condition: input.condition,
    tpo: input.tpo ?? null,
    candidates,
  };

  return {
    model,
    store: false,
    reasoning: { effort: "medium" },
    text: {
      verbosity: "low",
      format: {
        type: "json_schema",
        name: "outfit_ranking",
        description:
          "決定論的ルールで許可済みのトップス候補を、今日のコーデとして順位付けする。",
        strict: true,
        schema: responseSchema(candidates.map((candidate) => candidate.candidate_id)),
      },
    },
    max_output_tokens: 1600,
    safety_identifier: "my-ai-closet-single-user",
    instructions: [
      "あなたはメンズ韓国系ファッションに強いパーソナルスタイリストです。",
      "入力のcandidatesはプログラム側の決定論的ルールを通過済みです。候補の追加、ID変更、除外結果の変更は禁止です。",
      "ボトムスとの相性、色、シルエット、天候適性、韓国系の完成度、清潔感、大人っぽさ、TPO、季節感を総合評価してください。",
      "最近着ていないことは補助要素です。ファッションとしての相性を最優先し、未着用だけを理由に上位へ置かないでください。",
      "1〜3位は今日もっとも良いコーデとしてselection_typeをbestにしてください。",
      "4〜5位はdiscovery_eligibleがtrueで、かつ十分に自然なコーデだけをdiscoveryにしてください。不自然なら3件または4件で終了できます。",
      "理由は日本語で具体的かつ簡潔にし、200文字以内にしてください。",
    ].join("\n"),
    input: JSON.stringify(context),
  };
}

function extractResponseText(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const response = payload as {
    output_text?: unknown;
    output?: Array<{
      type?: unknown;
      content?: Array<{ type?: unknown; text?: unknown }>;
    }>;
  };
  if (typeof response.output_text === "string") return response.output_text;

  for (const item of response.output ?? []) {
    for (const content of item.content ?? []) {
      if (content.type === "output_text" && typeof content.text === "string") {
        return content.text;
      }
    }
  }
  return "";
}

export function validateAIRankingPayload(
  payload: unknown,
  candidates: RecommendationCandidate[],
): AIRankingItem[] {
  if (!payload || typeof payload !== "object") {
    throw new Error("AI評価の形式が不正です。");
  }
  const rankings = (payload as Partial<AIRankingPayload>).rankings;
  const minimum = Math.min(3, candidates.length);
  if (
    !Array.isArray(rankings) ||
    rankings.length < minimum ||
    rankings.length > Math.min(5, candidates.length)
  ) {
    throw new Error("AI評価の候補数が不正です。");
  }

  const candidateById = new Map(
    candidates.map((candidate) => [candidate.garment.id, candidate]),
  );
  const seen = new Set<string>();

  rankings.forEach((item, index) => {
    if (!item || typeof item !== "object") {
      throw new Error("AI評価の候補形式が不正です。");
    }
    const candidate = candidateById.get(item.candidate_id);
    if (!candidate || seen.has(item.candidate_id)) {
      throw new Error("AI評価に未登録または重複した候補IDがあります。");
    }
    if (
      !Number.isInteger(item.score) ||
      item.score < 0 ||
      item.score > 100
    ) {
      throw new Error("AI評価の点数が不正です。");
    }
    if (
      typeof item.reason !== "string" ||
      item.reason.trim().length === 0 ||
      item.reason.length > 200
    ) {
      throw new Error("AI評価の理由が不正です。");
    }
    if (index < 3 && item.selection_type !== "best") {
      throw new Error("AI評価の上位候補区分が不正です。");
    }
    if (index >= 3) {
      if (
        item.selection_type !== "discovery" ||
        !isDiscoveryEligible(candidate)
      ) {
        throw new Error("AI評価の発掘候補区分が不正です。");
      }
    }
    seen.add(item.candidate_id);
  });

  return rankings;
}

export async function rankRecommendationPlanWithAI(
  input: AIRankingInput,
  config: AIRankingConfig,
): Promise<{ recommendations: Recommendation[]; model: string }> {
  const apiKey = config.apiKey.trim();
  if (!apiKey) throw new Error("OPENAI_API_KEYが設定されていません。");
  if (input.plan.candidates.length === 0) {
    return { recommendations: [], model: config.model ?? DEFAULT_AI_RANKING_MODEL };
  }

  const model = config.model?.trim() || DEFAULT_AI_RANKING_MODEL;
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    config.timeoutMs ?? 12_000,
  );

  try {
    const response = await (config.fetchImpl ?? fetch)(
      "https://api.openai.com/v1/responses",
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(buildAIRankingRequest(input, model)),
        signal: controller.signal,
      },
    );
    if (!response.ok) {
      throw new Error(`OpenAI API error: ${response.status}`);
    }

    const responsePayload = (await response.json()) as unknown;
    const outputText = extractResponseText(responsePayload);
    if (!outputText) throw new Error("AI評価の出力が空です。");

    const rankings = validateAIRankingPayload(
      JSON.parse(outputText) as unknown,
      input.plan.candidates,
    );
    const candidateById = new Map(
      input.plan.candidates.map((candidate) => [
        candidate.garment.id,
        candidate,
      ]),
    );

    return {
      model,
      recommendations: rankings.map((item, index) => {
        const candidate = candidateById.get(item.candidate_id);
        if (!candidate) throw new Error("AI評価の候補IDが一致しません。");
        return {
          garment: candidate.garment,
          rank: index + 1,
          score: item.score,
          reason: item.reason.trim(),
          selectionType: item.selection_type,
          breakdown: candidate.breakdown,
          exceptionReason: candidate.exceptionReason,
          lastWornDate: candidate.lastWornDate,
        };
      }),
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function applyAIRankingOrFallback(
  input: AIRankingInput,
  config: AIRankingConfig,
  fallback: RecommendationResult,
): Promise<RecommendationResult> {
  if (input.plan.candidates.length === 0) return fallback;

  try {
    const aiResult = await rankRecommendationPlanWithAI(input, config);
    return {
      ...fallback,
      recommendations: aiResult.recommendations,
      rankingSource: "ai",
      aiModel: aiResult.model,
      aiWarning: null,
    };
  } catch {
    return {
      ...fallback,
      notices: fallback.notices.includes(AI_FALLBACK_NOTICE)
        ? [...fallback.notices]
        : [AI_FALLBACK_NOTICE, ...fallback.notices],
      rankingSource: "rules",
      aiModel: null,
      aiWarning: AI_FALLBACK_NOTICE,
    };
  }
}
