import { getSettings, saveSettings } from "@/db/repository";
import type { LocationCandidate } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json({ settings: await getSettings() });
  } catch (error) {
    const message = error instanceof Error ? error.message : "地域設定を読み込めませんでした。";
    return Response.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const payload = (await request.json()) as Partial<LocationCandidate>;
    if (
      typeof payload.id !== "number" ||
      typeof payload.name !== "string" ||
      typeof payload.country !== "string" ||
      typeof payload.latitude !== "number" ||
      typeof payload.longitude !== "number"
    ) {
      return Response.json({ error: "保存する地域を選択してください。" }, { status: 400 });
    }
    const settings = await saveSettings({
      id: payload.id,
      name: payload.name,
      admin1: typeof payload.admin1 === "string" ? payload.admin1 : null,
      country: payload.country,
      latitude: payload.latitude,
      longitude: payload.longitude,
      timezone: typeof payload.timezone === "string" ? payload.timezone : "Asia/Tokyo",
    });
    return Response.json({ settings });
  } catch (error) {
    const message = error instanceof Error ? error.message : "地域設定を保存できませんでした。";
    return Response.json({ error: message }, { status: 400 });
  }
}
