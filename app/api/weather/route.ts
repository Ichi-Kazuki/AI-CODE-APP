import { getSettings } from "@/db/repository";
import { getWeatherSafely } from "@/lib/weather";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const settings = await getSettings();
    return Response.json(await getWeatherSafely(settings));
  } catch {
    return Response.json({
      weather: null,
      warning: "天気情報を取得できませんでした。コーデ提案は天候なしで利用できます。",
    });
  }
}
