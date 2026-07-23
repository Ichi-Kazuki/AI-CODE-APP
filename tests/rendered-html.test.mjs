import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

const templateRoot = new URL("../", import.meta.url);

test("My AI Closetの主要フローが画面に実装されている", async () => {
  const [page, layout, recommendations] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../lib/recommendations.ts", import.meta.url), "utf8"),
  ]);
  assert.match(layout, /<html lang="ja">/i);
  assert.match(page, /My AI Closet/);
  assert.match(page, /今日の一着を/);
  assert.match(page, /今日履くボトムス/);
  assert.match(page, /コーデを考える/);
  assert.match(page, /これを着る/);
  assert.match(page, /\/api\/history/);
  assert.match(page, /現在気温/);
  assert.match(page, /今日の降水/);
  assert.match(page, /地域設定/);
  assert.match(page, /\/api\/weather/);
  assert.match(page, /\/api\/locations/);
  assert.match(page, /季節外のボトムスを手動で選ぶ/);
  assert.match(page, /AIスタイリスト評価/);
  assert.match(page, /ルールベース評価/);
  assert.match(page, /発掘候補/);
  assert.match(recommendations, /このボトムスは冬は寒く感じやすいため/);
  assert.doesNotMatch(page, /codex-preview|Your site is taking shape|react-loading-skeleton/i);
});

test("starter preview is removed and product metadata is present", async () => {
  const [page, layout, packageJson] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);

  await assert.rejects(access(new URL("../app/_sites-preview", templateRoot)));
  assert.match(page, /recommendations/);
  assert.match(layout, /My AI Closet \| 今日のコーデ/);
  assert.doesNotMatch(packageJson, /react-loading-skeleton/);
});
