import { searchJapaneseLocations } from "@/lib/weather";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
    if (query.length < 2) {
      return Response.json(
        { error: "地域名を2文字以上入力してください。" },
        { status: 400 },
      );
    }
    const locations = await searchJapaneseLocations(query);
    return Response.json({ locations });
  } catch (error) {
    const message = error instanceof Error ? error.message : "地域を検索できませんでした。";
    return Response.json({ error: message }, { status: 502 });
  }
}
