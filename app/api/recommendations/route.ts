import { listGarments, listHistory } from "@/db/repository";
import { tokyoDate } from "@/lib/dates";
import { recommendTops } from "@/lib/recommendations";
import type { Condition } from "@/lib/types";

const conditions = new Set<Condition>(["auto", "short", "long", "long_sleeve_shirt"]);

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as { bottomId?: string; condition?: Condition };
    if (!payload.bottomId) {
      return Response.json({ error: "今日履くボトムスを選択してください。" }, { status: 400 });
    }
    const condition = payload.condition && conditions.has(payload.condition) ? payload.condition : "auto";
    const [garments, history] = await Promise.all([listGarments(), listHistory()]);
    const bottom = garments.find(
      (item) => item.id === payload.bottomId && item.type === "bottom" && item.available,
    );
    if (!bottom) {
      return Response.json({ error: "選択したボトムスは現在利用できません。" }, { status: 400 });
    }
    return Response.json(
      recommendTops({ garments, history, bottom, condition, today: tokyoDate() }),
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "コーデを提案できませんでした。";
    return Response.json({ error: message }, { status: 500 });
  }
}
