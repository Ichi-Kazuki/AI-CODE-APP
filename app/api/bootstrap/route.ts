import { getSettings, listGarments, listHistory } from "@/db/repository";
import { shiftDate, tokyoDate } from "@/lib/dates";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [garments, history, settings] = await Promise.all([
      listGarments(),
      listHistory(),
      getSettings(),
    ]);
    const today = tokyoDate();
    const yesterday = history.find((entry) => entry.date === shiftDate(today, -1)) ?? null;
    return Response.json({ garments, history, settings, today, yesterday });
  } catch (error) {
    const message = error instanceof Error ? error.message : "データを読み込めませんでした。";
    return Response.json({ error: message }, { status: 500 });
  }
}
