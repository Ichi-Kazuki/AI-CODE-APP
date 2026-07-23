import { saveGarment } from "@/db/repository";
import type { GarmentInput } from "@/lib/types";

async function save(request: Request) {
  try {
    const input = (await request.json()) as GarmentInput;
    if (!input || !["top", "bottom"].includes(input.type)) {
      return Response.json({ error: "衣類の種類が正しくありません。" }, { status: 400 });
    }
    const garment = await saveGarment(input);
    return Response.json({ garment }, { status: input.id ? 200 : 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "衣類を保存できませんでした。";
    return Response.json({ error: message }, { status: 400 });
  }
}

export async function POST(request: Request) {
  return save(request);
}

export async function PATCH(request: Request) {
  return save(request);
}
