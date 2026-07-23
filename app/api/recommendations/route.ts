import { env } from "cloudflare:workers";
import { getSettings, listGarments, listHistory } from "@/db/repository";
import {
  applyAIRankingOrFallback,
} from "@/lib/ai-ranking";
import { tokyoDate } from "@/lib/dates";
import {
  buildRecommendationPlan,
  recommendFromPlan,
} from "@/lib/recommendations";
import type { Condition } from "@/lib/types";
import { getWeatherSafely } from "@/lib/weather";

const conditions = new Set<Condition>(["auto", "short", "long", "long_sleeve_shirt"]);

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as { bottomId?: string; condition?: Condition };
    if (!payload.bottomId) {
      return Response.json({ error: "今日履くボトムスを選択してください。" }, { status: 400 });
    }
    const condition = payload.condition && conditions.has(payload.condition) ? payload.condition : "auto";
    const [garments, history, settings] = await Promise.all([
      listGarments(),
      listHistory(),
      getSettings(),
    ]);
    const bottom = garments.find(
      (item) => item.id === payload.bottomId && item.type === "bottom" && item.available,
    );
    if (!bottom) {
      return Response.json({ error: "選択したボトムスは現在利用できません。" }, { status: 400 });
    }
    const weatherResult = await getWeatherSafely(settings);
    const today = tokyoDate();
    const plan = buildRecommendationPlan({
      garments,
      history,
      bottom,
      condition,
      today,
      weather: weatherResult.weather,
    });
    const fallback = recommendFromPlan(plan);
    if (weatherResult.warning) fallback.notices.unshift(weatherResult.warning);

    const runtimeEnv = env as unknown as {
      OPENAI_API_KEY?: string;
      OPENAI_MODEL?: string;
    };

    const result = await applyAIRankingOrFallback(
      {
        plan,
        bottom,
        condition,
        today,
        weather: weatherResult.weather,
      },
      {
        apiKey: runtimeEnv.OPENAI_API_KEY ?? "",
        model: runtimeEnv.OPENAI_MODEL,
      },
      fallback,
    );
    return Response.json({
      ...result,
      weatherWarning: weatherResult.warning,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "コーデを提案できませんでした。";
    return Response.json({ error: message }, { status: 500 });
  }
}
