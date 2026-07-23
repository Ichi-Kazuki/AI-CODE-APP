import { daysBetween, shiftDate } from "./dates.ts";
import type {
  Condition,
  Garment,
  OutfitHistory,
  Recommendation,
  RecommendationBreakdown,
  RecommendationResult,
  Season,
  WeatherSnapshot,
} from "./types.ts";

export interface RecommendationInput {
  garments: Garment[];
  history: OutfitHistory[];
  bottom: Garment;
  condition: Condition;
  today: string;
  limit?: number;
  weather?: WeatherSnapshot | null;
}

export interface RecommendationCandidate {
  garment: Garment;
  ruleScore: number;
  ruleReason: string;
  breakdown: RecommendationBreakdown;
  exceptionReason: string | null;
  lastWornDate: string | null;
  recentWearCount30Days: number;
}

export interface RecommendationPlan {
  candidates: RecommendationCandidate[];
  notices: string[];
  yesterday: OutfitHistory | null;
  weather: WeatherSnapshot | null;
  limit: number;
}

const neutralColors = new Set(["black", "white", "gray", "charcoal", "ivory", "navy"]);
const summerTopCategories = new Set([
  "short_sleeve_tshirt",
  "short_sleeve_shirt",
  "short_sleeve_polo",
  "long_sleeve_shirt",
]);

export function seasonForDate(date: string): Season {
  const month = Number(date.slice(5, 7));
  if (month >= 3 && month <= 5) return "spring";
  if (month >= 6 && month <= 8) return "summer";
  if (month >= 9 && month <= 11) return "autumn";
  return "winter";
}

export function isGarmentEligibleForSeason(
  garment: Garment,
  season: Season,
): boolean {
  if (!garment.season.includes(season)) return false;
  if (garment.type === "bottom") return true;
  if (season !== "summer") return true;

  if (!summerTopCategories.has(garment.category)) return false;
  if (garment.sleeveType === "long") {
    return garment.category === "long_sleeve_shirt";
  }
  return garment.sleeveType === "short";
}

export function bottomSeasonWarning(
  bottom: Garment,
  season: Season,
): string | null {
  if (bottom.type !== "bottom" || bottom.season.includes(season)) return null;
  if (season === "winter") {
    return "このボトムスは冬は寒く感じやすいため、通常はおすすめ対象外です。";
  }
  return "このボトムスは現在の季節では通常おすすめ対象外ですが、手動選択として提案を続けます。";
}

function lastWornDates(history: OutfitHistory[]) {
  const result = new Map<string, string>();
  for (const entry of history) {
    const current = result.get(entry.topId);
    if (!current || entry.date > current) result.set(entry.topId, entry.date);
  }
  return result;
}

function colorScore(top: Garment, bottom: Garment): number {
  const topColor = top.primaryColor;
  const bottomColor = bottom.primaryColor;
  if (bottomColor === "black") return neutralColors.has(topColor) ? 15 : 14;
  if (["gray", "light_gray", "charcoal"].includes(bottomColor)) {
    return ["white", "black", "navy", "blue", "light_blue", "burgundy"].includes(topColor)
      ? 15
      : 13;
  }
  if (["indigo", "indigo_blue", "blue", "light_blue"].includes(bottomColor)) {
    return ["white", "ivory", "gray", "black", "navy", "beige", "green"].includes(topColor)
      ? 15
      : 12;
  }
  if (bottomColor === "beige") {
    return ["white", "ivory", "black", "navy", "green", "blue", "burgundy"].includes(topColor)
      ? 15
      : 12;
  }
  if (topColor === bottomColor) return neutralColors.has(topColor) ? 13 : 11;
  return neutralColors.has(topColor) ? 14 : 12;
}

function silhouetteScore(top: Garment, bottom: Garment): number {
  if (["wide", "wide_tapered", "wide_straight"].includes(bottom.silhouette)) {
    if (["regular", "relaxed"].includes(top.silhouette)) return 20;
    if (top.silhouette === "oversized") return 18;
    if (top.silhouette === "compact") return 17;
    return 15;
  }
  if (["straight", "tapered", "slim"].includes(bottom.silhouette)) {
    if (["oversized", "relaxed"].includes(top.silhouette)) return 20;
    if (top.silhouette === "regular") return 18;
    return 16;
  }
  return 16;
}

function compatibilityScore(top: Garment, bottom: Garment): number {
  const overlap = top.styleTags.filter((tag) => bottom.styleTags.includes(tag)).length;
  let score = 18 + Math.min(4, overlap * 2);
  if (top.styleTags.includes("korean") && bottom.styleTags.includes("korean")) score += 2;
  if (["black", "gray", "charcoal"].includes(bottom.primaryColor)) score += 1;
  return Math.min(25, score);
}

function styleScore(top: Garment): number {
  let score = 3;
  if (top.styleTags.includes("korean")) score += 3;
  if (top.styleTags.some((tag) => ["clean", "minimal"].includes(tag))) score += 2;
  if (top.styleTags.some((tag) => ["smart", "oversized"].includes(tag))) score += 1;
  return Math.min(10, score);
}

export function weatherScore(
  top: Garment,
  weather: WeatherSnapshot | null | undefined,
): number {
  if (!weather) return 12;

  const temperature = weather.maxTemperature * 0.65 + weather.currentTemperature * 0.35;
  let score = 9;

  if (temperature >= 30) {
    score += top.sleeveType === "short" ? 4 : -5;
    if (top.thickness === "thin") score += 2;
    if (top.thickness === "thick") score -= 3;
  } else if (temperature >= 25) {
    score += top.sleeveType === "short" ? 3 : -1;
    if (top.thickness === "thin") score += 1;
    if (top.thickness === "thick") score -= 2;
  } else if (temperature >= 20) {
    if (top.sleeveType === "long") score += 2;
    if (top.thickness === "thick") score -= 1;
  } else if (temperature >= 15) {
    score += top.sleeveType === "long" ? 3 : -4;
    if (top.thickness === "thick") score += 1;
  } else {
    score += top.sleeveType === "long" ? 3 : -5;
    if (top.thickness === "thick") score += 3;
    if (top.thickness === "thin") score -= 2;
  }

  const material = top.material?.toLowerCase() ?? "";
  if (weather.humidity >= 75) {
    if (top.thickness === "thin") score += 1;
    if (top.thickness === "thick") score -= 1;
    if (["linen", "rayon"].some((value) => material.includes(value))) score += 1;
  }

  const wet =
    weather.currentPrecipitation > 0 ||
    weather.precipitationSum >= 1 ||
    (weather.precipitationProbability ?? 0) >= 50;
  if (wet) {
    if (top.rainSuitability !== null) score += Math.round((top.rainSuitability - 5) / 2);
    if (material.includes("polyester") || material.includes("nylon")) score += 1;
  }

  if (top.temperatureMin !== null && temperature < top.temperatureMin) {
    score -= Math.min(3, Math.ceil((top.temperatureMin - temperature) / 3));
  }
  if (top.temperatureMax !== null && temperature > top.temperatureMax) {
    score -= Math.min(3, Math.ceil((temperature - top.temperatureMax) / 3));
  }

  return Math.max(0, Math.min(15, score));
}

function rotationScore(
  top: Garment,
  history: OutfitHistory[],
  today: string,
  lastWorn: string | undefined,
): number {
  if (!lastWorn) return 5;
  const days = daysBetween(today, lastWorn);
  const recentCount = history.filter(
    (entry) => entry.topId === top.id && daysBetween(today, entry.date) <= 30,
  ).length;
  if (days >= 60) return 5;
  if (days >= 30) return 4;
  if (days >= 15) return recentCount <= 1 ? 4 : 3;
  if (days >= 10) return 2;
  return 0;
}

function createReason(top: Garment, bottom: Garment, breakdown: RecommendationBreakdown) {
  const points: string[] = [];
  if (breakdown.color >= 14) points.push(`${bottom.name}と色が合わせやすい`);
  if (breakdown.silhouette >= 18) points.push("上下のシルエットがきれいにまとまる");
  if (breakdown.style >= 8) points.push("韓国系・清潔感のある印象を作りやすい");
  if (breakdown.weather >= 13) points.push("今日の気温・湿度・降水に合わせやすい");
  if (breakdown.rotation >= 4) points.push("最近出番が少なく、ローテーションにも良い");
  if (points.length < 2) points.push(`${top.category.replaceAll("_", " ")}としてバランスが良い`);
  return `${points.slice(0, 2).join("。")}。`;
}

function scoreTop(
  top: Garment,
  bottom: Garment,
  history: OutfitHistory[],
  today: string,
  yesterdayTop: Garment | null,
  lastWorn: string | undefined,
  weather: WeatherSnapshot | null | undefined,
) {
  const repeatPenalty =
    yesterdayTop && yesterdayTop.primaryColor === top.primaryColor ? -3 : 0;
  const breakdown: RecommendationBreakdown = {
    compatibility: compatibilityScore(top, bottom),
    silhouette: silhouetteScore(top, bottom),
    color: colorScore(top, bottom),
    weather: weatherScore(top, weather),
    style: styleScore(top),
    tpo: 8,
    rotation: rotationScore(top, history, today, lastWorn),
    colorRepeatPenalty: repeatPenalty,
  };
  const score = Math.max(
    0,
    Math.min(100, Object.values(breakdown).reduce((total, value) => total + value, 0)),
  );
  return { breakdown, score, reason: createReason(top, bottom, breakdown) };
}

function matchesCondition(top: Garment, condition: Condition) {
  if (condition === "auto") return true;
  if (condition === "short") return top.sleeveType === "short";
  if (condition === "long") return top.sleeveType === "long";
  return top.category === "long_sleeve_shirt";
}

export function buildRecommendationPlan({
  garments,
  history,
  bottom,
  condition,
  today,
  limit = 5,
  weather = null,
}: RecommendationInput): RecommendationPlan {
  const currentSeason = seasonForDate(today);
  const tops = garments.filter(
    (item) =>
      item.type === "top" &&
      item.available &&
      isGarmentEligibleForSeason(item, currentSeason) &&
      matchesCondition(item, condition),
  );
  const topById = new Map(garments.map((item) => [item.id, item]));
  const lastWorn = lastWornDates(history);
  const yesterday = history.find((entry) => entry.date === shiftDate(today, -1)) ?? null;
  const yesterdayTop = yesterday ? topById.get(yesterday.topId) ?? null : null;
  const explicitYesterdayCategory =
    condition === "long_sleeve_shirt" && yesterdayTop?.category === "long_sleeve_shirt";

  const scored = tops.map((top) => {
    const result = scoreTop(
      top,
      bottom,
      history,
      today,
      yesterdayTop,
      lastWorn.get(top.id),
      weather,
    );
    return {
      top,
      ...result,
      lastWornDate: lastWorn.get(top.id) ?? null,
      recentWearCount30Days: history.filter(
        (entry) =>
          entry.topId === top.id &&
          daysBetween(today, entry.date) >= 0 &&
          daysBetween(today, entry.date) <= 30,
      ).length,
    };
  });

  const sortByScore = (a: (typeof scored)[number], b: (typeof scored)[number]) =>
    b.score - a.score || a.top.name.localeCompare(b.top.name, "ja");
  const withinRotation = scored.filter(
    (item) => !item.lastWornDate || daysBetween(today, item.lastWornDate) >= 10,
  );
  const strict = withinRotation
    .filter(
      (item) =>
        !yesterdayTop ||
        explicitYesterdayCategory ||
        item.top.category !== yesterdayTop.category,
    )
    .sort(sortByScore);

  const selected: Array<(typeof scored)[number] & { exceptionReason: string | null }> =
    strict.map((item) => ({ ...item, exceptionReason: null }));
  const selectedIds = new Set(selected.map((item) => item.top.id));
  const notices: string[] = [];
  const seasonalBottomNotice = bottomSeasonWarning(bottom, currentSeason);
  if (seasonalBottomNotice) notices.push(seasonalBottomNotice);

  if (selected.length < limit && yesterdayTop && !explicitYesterdayCategory) {
    const sameCategory = withinRotation
      .filter(
        (item) => item.top.category === yesterdayTop.category && !selectedIds.has(item.top.id),
      )
      .sort(sortByScore);
    for (const item of sameCategory.slice(0, Math.max(0, limit - selected.length))) {
      if (selected.length >= limit) break;
      selected.push({
        ...item,
        exceptionReason: "候補不足のため、昨日と同じカテゴリを例外的に表示しています。",
      });
      selectedIds.add(item.top.id);
    }
    if (sameCategory.length > 0) {
      notices.push("候補不足のため、昨日と同じカテゴリの制限を一部緩和しました。");
    }
  }

  if (selected.length < limit) {
    const rotationExceptions = scored
      .filter(
        (item) =>
          item.lastWornDate &&
          daysBetween(today, item.lastWornDate) < 10 &&
          !selectedIds.has(item.top.id),
      )
      .sort((a, b) => {
        const aDays = daysBetween(today, a.lastWornDate as string);
        const bDays = daysBetween(today, b.lastWornDate as string);
        return bDays - aDays || sortByScore(a, b);
      });
    for (const item of rotationExceptions.slice(0, Math.max(0, limit - selected.length))) {
      if (selected.length >= limit) break;
      selected.push({
        ...item,
        exceptionReason: "本来は10日ルール上避けたいアイテムですが、候補不足のため表示しています。",
      });
      selectedIds.add(item.top.id);
    }
    if (rotationExceptions.length > 0) {
      notices.push("候補不足のため、10日ルール対象を最終着用日が古い順に追加しました。");
    }
  }

  if (selected.length < limit) {
    notices.push(`条件に合うトップスは${selected.length}件でした。`);
  }

  if (
    weather &&
    weather.maxTemperature >= 30 &&
    ["long", "long_sleeve_shirt"].includes(condition)
  ) {
    notices.unshift(
      `今日の最高気温は${Math.round(weather.maxTemperature)}℃です。長袖は暑く感じる可能性があります。`,
    );
  }

  return {
    candidates: selected.map((item) => ({
      garment: item.top,
      ruleScore: item.score,
      ruleReason: item.reason,
      breakdown: item.breakdown,
      exceptionReason: item.exceptionReason,
      lastWornDate: item.lastWornDate,
      recentWearCount30Days: item.recentWearCount30Days,
    })),
    notices,
    yesterday,
    weather,
    limit,
  };
}

export function recommendFromPlan(plan: RecommendationPlan): RecommendationResult {
  const recommendations: Recommendation[] = plan.candidates
    .slice(0, plan.limit)
    .map((item, index) => ({
      garment: item.garment,
      rank: index + 1,
      score: item.ruleScore,
      reason: item.ruleReason,
      selectionType: "standard",
      breakdown: item.breakdown,
      exceptionReason: item.exceptionReason,
      lastWornDate: item.lastWornDate,
    }));

  return {
    recommendations,
    notices: [...plan.notices],
    yesterday: plan.yesterday,
    weather: plan.weather,
    weatherWarning: null,
    rankingSource: "rules",
    aiModel: null,
    aiWarning: null,
  };
}

export function recommendTops(input: RecommendationInput): RecommendationResult {
  return recommendFromPlan(buildRecommendationPlan(input));
}
