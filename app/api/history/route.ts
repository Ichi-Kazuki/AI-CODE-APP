import { deleteHistory, saveHistory } from "@/db/repository";
import type { Condition, WeatherSnapshot } from "@/lib/types";

export async function PUT(request: Request) {
  try {
    const payload = (await request.json()) as {
      date?: string;
      topId?: string;
      bottomId?: string;
      context?: Condition;
      recommendationRank?: number | null;
      weather?: WeatherSnapshot | null;
    };
    if (!payload.date || !payload.topId || !payload.bottomId) {
      return Response.json({ error: "日付、トップス、ボトムスは必須です。" }, { status: 400 });
    }
    const history = await saveHistory({
      date: payload.date,
      topId: payload.topId,
      bottomId: payload.bottomId,
      context: payload.context ?? "auto",
      recommendationRank: payload.recommendationRank,
      weather: payload.weather ?? null,
    });
    return Response.json({ history });
  } catch (error) {
    const message = error instanceof Error ? error.message : "着用履歴を保存できませんでした。";
    return Response.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  try {
    const payload = (await request.json()) as { id?: string };
    if (!payload.id) {
      return Response.json({ error: "削除する履歴を選択してください。" }, { status: 400 });
    }
    await deleteHistory(payload.id);
    return Response.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "着用履歴を削除できませんでした。";
    return Response.json({ error: message }, { status: 400 });
  }
}
