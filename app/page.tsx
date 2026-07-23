"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { shiftDate } from "@/lib/dates";
import {
  bottomSeasonWarning,
  isGarmentEligibleForSeason,
  seasonForDate,
} from "@/lib/recommendations";
import type {
  AppSettings,
  Condition,
  Garment,
  GarmentInput,
  LocationCandidate,
  OutfitHistory,
  Recommendation,
  RecommendationResult,
  WeatherSnapshot,
} from "@/lib/types";

type View = "today" | "closet" | "history" | "settings";

interface BootstrapData {
  garments: Garment[];
  history: OutfitHistory[];
  settings: AppSettings;
  today: string;
  yesterday: OutfitHistory | null;
}

interface WeatherResponse {
  weather: WeatherSnapshot | null;
  warning: string | null;
}

interface GarmentDraft extends GarmentInput {
  styleTags: string[];
}

const conditionOptions: Array<{ value: Condition; label: string; note: string }> = [
  { value: "auto", label: "おまかせ", note: "全トップス" },
  { value: "short", label: "半袖", note: "半袖だけ" },
  { value: "long", label: "長袖", note: "長袖全般" },
  { value: "long_sleeve_shirt", label: "長袖シャツ", note: "シャツだけ" },
];

const categoryOptions = {
  top: [
    ["short_sleeve_tshirt", "半袖Tシャツ"],
    ["short_sleeve_shirt", "半袖シャツ"],
    ["short_sleeve_polo", "半袖ポロ"],
    ["short_sleeve_knit", "半袖ニット"],
    ["long_sleeve_tshirt", "長袖Tシャツ"],
    ["long_sleeve_shirt", "長袖シャツ"],
    ["knit", "ニット"],
    ["sweatshirt", "スウェット"],
    ["hoodie", "パーカー"],
    ["cardigan", "カーディガン"],
    ["knit_polo", "ニットポロ"],
    ["flannel", "フランネル"],
    ["shirt_jacket", "シャツジャケット"],
    ["outerwear", "アウター"],
  ],
  bottom: [
    ["slacks", "スラックス"],
    ["denim", "デニム"],
    ["chino", "チノパン"],
    ["cargo", "カーゴパンツ"],
    ["shorts", "ショートパンツ"],
    ["wide_slacks", "ワイドスラックス"],
    ["wide_tapered_jeans", "ワイドテーパードジーンズ"],
    ["wide_chino", "ワイドチノ"],
    ["straight_jeans", "ストレートジーンズ"],
    ["wide_straight_jeans", "ワイドストレートジーンズ"],
    ["wide_cargo_pants", "ワイドカーゴパンツ"],
    ["jeans", "ジーンズ"],
  ],
} as const;

const colorOptions = [
  ["black", "黒"],
  ["white", "白"],
  ["ivory", "アイボリー"],
  ["gray", "グレー"],
  ["light_gray", "ライトグレー"],
  ["charcoal", "チャコール"],
  ["navy", "ネイビー"],
  ["blue", "ブルー"],
  ["light_blue", "ライトブルー"],
  ["indigo", "インディゴ"],
  ["indigo_blue", "インディゴブルー"],
  ["beige", "ベージュ"],
  ["green", "グリーン"],
  ["burgundy", "バーガンディ"],
] as const;

const silhouetteOptions = [
  ["compact", "コンパクト"],
  ["regular", "レギュラー"],
  ["relaxed", "リラックス"],
  ["oversized", "オーバーサイズ"],
  ["straight", "ストレート"],
  ["tapered", "テーパード"],
  ["wide", "ワイド"],
  ["wide_tapered", "ワイドテーパード"],
  ["wide_straight", "ワイドストレート"],
  ["unknown", "未設定"],
] as const;

const fitOptions = [
  ["regular", "レギュラー"],
  ["wide", "ワイド"],
  ["relaxed", "リラックス"],
  ["slim", "スリム"],
  ["unknown", "未設定"],
] as const;

const styleOptions = [
  ["korean", "韓国系"],
  ["clean", "清潔感"],
  ["minimal", "ミニマル"],
  ["smart", "きれいめ"],
  ["casual", "カジュアル"],
  ["street", "ストリート"],
] as const;

const categoryLabels = Object.fromEntries(
  [...categoryOptions.top, ...categoryOptions.bottom],
) as Record<string, string>;
const colorLabels = Object.fromEntries(colorOptions) as Record<string, string>;
const silhouetteLabels = Object.fromEntries(silhouetteOptions) as Record<string, string>;
const conditionLabels = Object.fromEntries(
  conditionOptions.map((option) => [option.value, option.label]),
) as Record<Condition, string>;
const seasonLabels: Record<string, string> = {
  spring: "春",
  summer: "夏",
  autumn: "秋",
  winter: "冬",
};

const colorHex: Record<string, string> = {
  black: "#262626",
  white: "#f8f7f2",
  ivory: "#eee7d5",
  gray: "#a5a5a2",
  light_gray: "#d2d4d3",
  charcoal: "#535553",
  navy: "#26344c",
  blue: "#5e83aa",
  light_blue: "#aac7dc",
  indigo: "#405a7a",
  indigo_blue: "#344d70",
  beige: "#cdbb99",
  green: "#7d947d",
  burgundy: "#793e4b",
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? "処理に失敗しました。");
  return data;
}

function formatDate(date: string, includeWeekday = true) {
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: includeWeekday ? "short" : undefined,
  }).format(new Date(`${date}T12:00:00+09:00`));
}

function garmentDraft(garment?: Garment): GarmentDraft {
  if (garment) {
    return {
      ...garment,
      secondaryColor: garment.secondaryColor,
      material: garment.material,
      notes: garment.notes,
      groupCode: garment.groupCode,
      imageUrl: garment.imageUrl,
    };
  }
  return {
    name: "",
    type: "top",
    category: "short_sleeve_tshirt",
    sleeveType: "short",
    primaryColor: "white",
    pattern: "solid",
    thickness: "thin",
    silhouette: "regular",
    fit: "regular",
    season: [],
    styleTags: ["clean"],
    formality: "medium",
    available: true,
  };
}

function ColorSwatch({ color, large = false }: { color: string; large?: boolean }) {
  return (
    <span
      className={`color-swatch${large ? " color-swatch--large" : ""}`}
      style={{ backgroundColor: colorHex[color] ?? "#d6d2ca" }}
      aria-hidden="true"
    />
  );
}

function EmptyState({ icon, title, body }: { icon: string; title: string; body: string }) {
  return (
    <div className="empty-state">
      <span className="empty-state__icon" aria-hidden="true">{icon}</span>
      <strong>{title}</strong>
      <p>{body}</p>
    </div>
  );
}

export default function Home() {
  const [view, setView] = useState<View>("today");
  const [data, setData] = useState<BootstrapData | null>(null);
  const [selectedBottomId, setSelectedBottomId] = useState<string | null>(null);
  const [condition, setCondition] = useState<Condition>("auto");
  const [results, setResults] = useState<RecommendationResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [wearCandidate, setWearCandidate] = useState<Recommendation | null>(null);
  const [editingGarment, setEditingGarment] = useState<GarmentDraft | null>(null);
  const [closetType, setClosetType] = useState<"top" | "bottom">("top");
  const [historyDraft, setHistoryDraft] = useState<{
    id?: string;
    date: string;
    topId: string;
    bottomId: string;
    context: Condition;
  } | null>(null);
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [weatherWarning, setWeatherWarning] = useState<string | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [locationQuery, setLocationQuery] = useState("");
  const [locationResults, setLocationResults] = useState<LocationCandidate[]>([]);
  const [searchingLocations, setSearchingLocations] = useState(false);
  const [savingLocationId, setSavingLocationId] = useState<number | null>(null);

  const loadData = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError(null);
    try {
      const nextData = await requestJson<BootstrapData>("/api/bootstrap", { cache: "no-store" });
      setData(nextData);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "読み込みに失敗しました。");
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  const loadWeather = useCallback(async () => {
    setWeatherLoading(true);
    try {
      const response = await requestJson<WeatherResponse>("/api/weather", {
        cache: "no-store",
      });
      setWeather(response.weather);
      setWeatherWarning(response.warning);
    } catch {
      setWeather(null);
      setWeatherWarning("天気情報を取得できませんでした。コーデ提案は天候なしで利用できます。");
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadData(), 0);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  useEffect(() => {
    if (!data?.settings.updatedAt) return;
    const timer = window.setTimeout(() => void loadWeather(), 0);
    return () => window.clearTimeout(timer);
  }, [data?.settings.updatedAt, loadWeather]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const garmentById = useMemo(
    () => new Map(data?.garments.map((garment) => [garment.id, garment]) ?? []),
    [data],
  );
  const tops = useMemo(
    () => data?.garments.filter((item) => item.type === "top") ?? [],
    [data],
  );
  const bottoms = useMemo(
    () => data?.garments.filter((item) => item.type === "bottom") ?? [],
    [data],
  );
  const currentSeason = data ? seasonForDate(data.today) : null;
  const selectableBottoms = bottoms.filter((item) => item.available);
  const availableBottoms = currentSeason
    ? selectableBottoms.filter((item) =>
        isGarmentEligibleForSeason(item, currentSeason),
      )
    : selectableBottoms;
  const outOfSeasonBottoms = currentSeason
    ? selectableBottoms.filter(
        (item) => !isGarmentEligibleForSeason(item, currentSeason),
      )
    : [];
  const selectedBottom = selectedBottomId
    ? garmentById.get(selectedBottomId) ?? null
    : null;
  const selectedBottomWarning =
    selectedBottom && currentSeason
      ? bottomSeasonWarning(selectedBottom, currentSeason)
      : null;
  const yesterdayTop = data?.yesterday ? garmentById.get(data.yesterday.topId) : null;
  const yesterdayBottom = data?.yesterday ? garmentById.get(data.yesterday.bottomId) : null;
  const todayHistory = data?.history.find((entry) => entry.date === data.today) ?? null;

  async function generateRecommendations() {
    if (!selectedBottomId) {
      setError("今日履くボトムスを選択してください。");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const nextResults = await requestJson<RecommendationResult>("/api/recommendations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ bottomId: selectedBottomId, condition }),
      });
      setResults(nextResults);
      setWeather(nextResults.weather);
      setWeatherWarning(nextResults.weatherWarning);
      window.setTimeout(() => {
        document.getElementById("recommendations")?.scrollIntoView({ behavior: "smooth" });
      }, 50);
    } catch (recommendationError) {
      setError(
        recommendationError instanceof Error
          ? recommendationError.message
          : "コーデを提案できませんでした。",
      );
    } finally {
      setBusy(false);
    }
  }

  async function confirmWear() {
    if (!wearCandidate || !data || !selectedBottomId) return;
    setBusy(true);
    try {
      await requestJson<{ history: OutfitHistory }>("/api/history", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          date: data.today,
          topId: wearCandidate.garment.id,
          bottomId: selectedBottomId,
          context: condition,
          recommendationRank: wearCandidate.rank,
          weather: results?.weather ?? weather,
        }),
      });
      setWearCandidate(null);
      setToast(todayHistory ? "今日の着用記録を更新しました。" : "今日のコーデを記録しました。");
      await loadData(true);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "着用履歴を保存できませんでした。");
    } finally {
      setBusy(false);
    }
  }

  async function submitGarment() {
    if (!editingGarment) return;
    setBusy(true);
    setError(null);
    try {
      const method = editingGarment.id ? "PATCH" : "POST";
      await requestJson<{ garment: Garment }>("/api/garments", {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(editingGarment),
      });
      setEditingGarment(null);
      setToast(editingGarment.id ? "衣類情報を更新しました。" : "衣類を登録しました。");
      await loadData(true);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "衣類を保存できませんでした。");
    } finally {
      setBusy(false);
    }
  }

  async function toggleAvailability(garment: Garment) {
    setBusy(true);
    try {
      await requestJson<{ garment: Garment }>("/api/garments", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...garment, available: !garment.available }),
      });
      setToast(garment.available ? "着用不可にしました。" : "着用可能に戻しました。");
      await loadData(true);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "状態を変更できませんでした。");
    } finally {
      setBusy(false);
    }
  }

  async function submitHistoryDraft() {
    if (!historyDraft?.topId || !historyDraft.bottomId) {
      setError("トップスとボトムスを選択してください。");
      return;
    }
    setBusy(true);
    try {
      await requestJson<{ history: OutfitHistory }>("/api/history", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(historyDraft),
      });
      setHistoryDraft(null);
      setToast("着用履歴を保存しました。");
      await loadData(true);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "履歴を保存できませんでした。");
    } finally {
      setBusy(false);
    }
  }

  async function removeHistory(entry: OutfitHistory) {
    if (!window.confirm(`${formatDate(entry.date, false)}の着用履歴を削除しますか？`)) return;
    setBusy(true);
    try {
      await requestJson<{ ok: true }>("/api/history", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: entry.id }),
      });
      setToast("着用履歴を削除しました。");
      await loadData(true);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "履歴を削除できませんでした。");
    } finally {
      setBusy(false);
    }
  }

  async function searchLocations(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = locationQuery.trim();
    if (query.length < 2) {
      setError("地域名を2文字以上入力してください。");
      return;
    }
    setSearchingLocations(true);
    setError(null);
    try {
      const response = await requestJson<{ locations: LocationCandidate[] }>(
        `/api/locations?q=${encodeURIComponent(query)}`,
        { cache: "no-store" },
      );
      setLocationResults(response.locations);
      if (response.locations.length === 0) {
        setError("候補が見つかりませんでした。市区町村名を変えてお試しください。");
      }
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : "地域を検索できませんでした。");
    } finally {
      setSearchingLocations(false);
    }
  }

  async function saveLocation(location: LocationCandidate) {
    setSavingLocationId(location.id);
    setError(null);
    try {
      const response = await requestJson<{ settings: AppSettings }>("/api/settings", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(location),
      });
      setData((current) => current ? { ...current, settings: response.settings } : current);
      setResults(null);
      setLocationResults([]);
      setLocationQuery("");
      setToast(`${response.settings.locationName}を天気の地域に設定しました。`);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "地域設定を保存できませんでした。");
    } finally {
      setSavingLocationId(null);
    }
  }

  function openHistory(entry?: OutfitHistory, date?: string) {
    setHistoryDraft({
      id: entry?.id,
      date: entry?.date ?? date ?? data?.today ?? "",
      topId: entry?.topId ?? tops.find((item) => item.available)?.id ?? "",
      bottomId: entry?.bottomId ?? availableBottoms[0]?.id ?? "",
      context: entry?.context ?? "auto",
    });
  }

  if (loading) {
    return (
      <main className="app-shell app-shell--loading" aria-live="polite">
        <div className="brand-mark">MC</div>
        <p className="eyebrow">MY AI CLOSET</p>
        <h1>クローゼットを準備中</h1>
        <div className="loading-line" />
        <div className="loading-card" />
        <span className="sr-only">読み込んでいます</span>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="app-shell app-shell--centered">
        <EmptyState icon="!" title="読み込めませんでした" body={error ?? "少し時間を置いてお試しください。"} />
        <button className="primary-button" type="button" onClick={() => void loadData()}>
          もう一度読み込む
        </button>
      </main>
    );
  }

  return (
    <div className="app-frame">
      <header className="topbar">
        <button className="brand" type="button" onClick={() => setView("today")} aria-label="今日の画面へ">
          <span className="brand-mark brand-mark--small">MC</span>
          <span><strong>My AI Closet</strong><small>今日のコーデ</small></span>
        </button>
        <span className="phase-badge">Phase 2</span>
      </header>

      <main className="app-shell">
        {error && (
          <div className="alert alert--error" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)} aria-label="エラーを閉じる">×</button>
          </div>
        )}

        {view === "today" && (
          <>
            <section className="hero">
              <p className="eyebrow">{formatDate(data.today)}</p>
              <h1>今日の一着を、<br /><em>迷わず決める。</em></h1>
              <p>ボトムスを選ぶだけ。履歴・相性・今日の天気から、トップ5をつくります。</p>
            </section>

            <section className={`weather-card${weather ? "" : " weather-card--fallback"}`} aria-label="今日の天気">
              <div className="weather-card__heading">
                <div>
                  <span className="section-kicker">TODAY&apos;S WEATHER</span>
                  <strong>{data.settings.locationName}</strong>
                </div>
                <button type="button" onClick={() => setView("settings")}>地域を変更</button>
              </div>
              {weatherLoading ? (
                <div className="weather-loading" aria-live="polite">
                  <span />
                  <p>天気を取得しています…</p>
                </div>
              ) : weather ? (
                <>
                  <div className="weather-card__main">
                    <div>
                      <span>{weather.weatherLabel}</span>
                      <strong>{Math.round(weather.currentTemperature)}<small>℃</small></strong>
                      <small>現在気温</small>
                    </div>
                    <dl className="weather-metrics">
                      <div><dt>最高</dt><dd>{Math.round(weather.maxTemperature)}℃</dd></div>
                      <div><dt>最低</dt><dd>{Math.round(weather.minTemperature)}℃</dd></div>
                      <div><dt>湿度</dt><dd>{Math.round(weather.humidity)}%</dd></div>
                    </dl>
                  </div>
                  <div className="rain-metrics">
                    <span>現在の降水 <strong>{weather.currentPrecipitation.toFixed(1)} mm</strong></span>
                    <span>今日の降水 <strong>{weather.precipitationSum.toFixed(1)} mm</strong></span>
                    <span>降水確率 <strong>{weather.precipitationProbability === null ? "—" : `${Math.round(weather.precipitationProbability)}%`}</strong></span>
                  </div>
                </>
              ) : (
                <div className="weather-fallback">
                  <strong>天気なしでも提案できます</strong>
                  <p>{weatherWarning ?? "天気情報を取得できませんでした。"}</p>
                  <button type="button" onClick={() => void loadWeather()}>もう一度取得</button>
                </div>
              )}
            </section>

            <section className="yesterday-card" aria-label="昨日の着用情報">
              <div className="section-number">00</div>
              <div className="yesterday-card__content">
                <span className="section-kicker">YESTERDAY</span>
                {yesterdayTop ? (
                  <>
                    <strong>{yesterdayTop.name}</strong>
                    <span>{yesterdayBottom?.name ?? "ボトムス情報なし"}</span>
                  </>
                ) : (
                  <>
                    <strong>昨日の記録はありません</strong>
                    <button
                      className="text-button"
                      type="button"
                      onClick={() => openHistory(undefined, shiftDate(data.today, -1))}
                    >
                      昨日のコーデを登録
                    </button>
                  </>
                )}
              </div>
              {yesterdayTop && <ColorSwatch color={yesterdayTop.primaryColor} large />}
            </section>

            <section className="workflow-section" aria-labelledby="bottom-heading">
              <div className="section-heading">
                <span className="section-number">01</span>
                <div>
                  <span className="section-kicker">CHOOSE BOTTOMS</span>
                  <h2 id="bottom-heading">今日履くボトムス</h2>
                </div>
              </div>
              <div className="bottom-grid">
                {availableBottoms.map((bottom) => (
                  <button
                    type="button"
                    key={bottom.id}
                    className={`bottom-card${selectedBottomId === bottom.id ? " is-selected" : ""}`}
                    onClick={() => {
                      setSelectedBottomId(bottom.id);
                      setResults(null);
                    }}
                    aria-pressed={selectedBottomId === bottom.id}
                  >
                    <ColorSwatch color={bottom.primaryColor} large />
                    <span className="bottom-card__copy">
                      <strong>{bottom.name}</strong>
                      <small>{silhouetteLabels[bottom.silhouette] ?? bottom.silhouette}</small>
                    </span>
                    <span className="selection-mark" aria-hidden="true">✓</span>
                  </button>
                ))}
              </div>
              {outOfSeasonBottoms.length > 0 && (
                <details className="seasonal-exceptions">
                  <summary>
                    季節外のボトムスを手動で選ぶ
                    <span>{outOfSeasonBottoms.length}</span>
                  </summary>
                  <p>通常候補には含まれませんが、選択してコーデ提案を続けられます。</p>
                  <div className="bottom-grid">
                    {outOfSeasonBottoms.map((bottom) => (
                      <button
                        type="button"
                        key={bottom.id}
                        className={`bottom-card bottom-card--seasonal${selectedBottomId === bottom.id ? " is-selected" : ""}`}
                        onClick={() => {
                          setSelectedBottomId(bottom.id);
                          setResults(null);
                        }}
                        aria-pressed={selectedBottomId === bottom.id}
                      >
                        <ColorSwatch color={bottom.primaryColor} large />
                        <span className="bottom-card__copy">
                          <strong>{bottom.name}</strong>
                          <small>季節外・手動選択できます</small>
                        </span>
                        <span className="selection-mark" aria-hidden="true">✓</span>
                      </button>
                    ))}
                  </div>
                </details>
              )}
              {selectedBottomWarning && (
                <div className="alert alert--notice seasonal-warning" role="status">
                  {selectedBottomWarning}
                </div>
              )}
            </section>

            <section className="workflow-section" aria-labelledby="condition-heading">
              <div className="section-heading">
                <span className="section-number">02</span>
                <div>
                  <span className="section-kicker">SET A MOOD</span>
                  <h2 id="condition-heading">今日の条件</h2>
                </div>
              </div>
              <div className="condition-grid">
                {conditionOptions.map((option) => (
                  <button
                    type="button"
                    key={option.value}
                    className={`condition-chip${condition === option.value ? " is-selected" : ""}`}
                    onClick={() => {
                      setCondition(option.value);
                      setResults(null);
                    }}
                    aria-pressed={condition === option.value}
                  >
                    <strong>{option.label}</strong>
                    <small>{option.note}</small>
                  </button>
                ))}
              </div>
            </section>

            <button
              className="primary-button primary-button--hero"
              type="button"
              onClick={() => void generateRecommendations()}
              disabled={busy}
            >
              <span>{busy ? "コーデを考えています…" : "コーデを考える"}</span>
              <span aria-hidden="true">→</span>
            </button>

            {todayHistory && (
              <div className="today-record">
                <span>今日の記録</span>
                <strong>{garmentById.get(todayHistory.topId)?.name ?? "登録済み"}</strong>
              </div>
            )}

            {results && (
              <section id="recommendations" className="recommendations" aria-labelledby="recommendations-heading">
                <div className="results-intro">
                  <span className="section-kicker">TODAY&apos;S TOP 5</span>
                  <h2 id="recommendations-heading">今日のおすすめ</h2>
                  <p>{garmentById.get(selectedBottomId ?? "")?.name} × {conditionLabels[condition]}</p>
                  <span className={`ranking-source ranking-source--${results.rankingSource}`}>
                    {results.rankingSource === "ai" ? "AIスタイリスト評価" : "ルールベース評価"}
                  </span>
                </div>

                {results.notices.map((notice) => (
                  <div className="alert alert--notice" key={notice}>{notice}</div>
                ))}

                <div className="recommendation-list">
                  {results.recommendations.map((recommendation) => (
                    <article className={`recommendation-card rank-${recommendation.rank}`} key={recommendation.garment.id}>
                      <div className="rank-block">
                        <span className="rank-label">RANK</span>
                        <strong>{String(recommendation.rank).padStart(2, "0")}</strong>
                      </div>
                      <div className="recommendation-card__body">
                        <div className="recommendation-title">
                          <div>
                            <div className="recommendation-labels">
                              <span className="category-label">{categoryLabels[recommendation.garment.category] ?? recommendation.garment.category}</span>
                              {recommendation.selectionType === "discovery" && (
                                <span className="discovery-label">発掘候補</span>
                              )}
                            </div>
                            <h3>{recommendation.garment.name}</h3>
                          </div>
                          <div className="score"><strong>{recommendation.score}</strong><span>/100</span></div>
                        </div>
                        <div className="tag-row">
                          <span><ColorSwatch color={recommendation.garment.primaryColor} />{colorLabels[recommendation.garment.primaryColor] ?? recommendation.garment.primaryColor}</span>
                          <span>{silhouetteLabels[recommendation.garment.silhouette] ?? recommendation.garment.silhouette}</span>
                          {recommendation.garment.styleTags.slice(0, 2).map((tag) => <span key={tag}>{tag}</span>)}
                          <span>天候 {recommendation.breakdown.weather}/15</span>
                        </div>
                        <p className="recommendation-reason">{recommendation.reason}</p>
                        {recommendation.exceptionReason && (
                          <p className="exception-note"><strong>例外候補</strong>{recommendation.exceptionReason}</p>
                        )}
                        <button className="wear-button" type="button" onClick={() => setWearCandidate(recommendation)}>
                          これを着る <span aria-hidden="true">↗</span>
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {view === "closet" && (
          <section className="page-section">
            <div className="page-title-row">
              <div>
                <span className="section-kicker">MY WARDROBE</span>
                <h1>クローゼット</h1>
                <p>手持ち服を登録し、提案に使う服を管理します。</p>
              </div>
              <button className="add-button" type="button" onClick={() => setEditingGarment(garmentDraft())}>＋ 服を登録</button>
            </div>
            <div className="segmented-control" aria-label="衣類タイプ">
              <button type="button" className={closetType === "top" ? "is-selected" : ""} onClick={() => setClosetType("top")}>トップス <span>{tops.length}</span></button>
              <button type="button" className={closetType === "bottom" ? "is-selected" : ""} onClick={() => setClosetType("bottom")}>ボトムス <span>{bottoms.length}</span></button>
            </div>
            <div className="closet-list">
              {data.garments.filter((item) => item.type === closetType).map((garment) => (
                <article className={`closet-card${!garment.available ? " is-unavailable" : ""}`} key={garment.id}>
                  <ColorSwatch color={garment.primaryColor} large />
                  <div className="closet-card__body">
                    <div className="closet-card__title">
                      <div><strong>{garment.name}</strong><span>{categoryLabels[garment.category] ?? garment.category}</span></div>
                      <span className={`status-pill${garment.available ? "" : " status-pill--off"}`}>{garment.available ? "着用可能" : "着用不可"}</span>
                    </div>
                    <div className="tag-row">
                      <span>{colorLabels[garment.primaryColor] ?? garment.primaryColor}</span>
                      <span>{silhouetteLabels[garment.silhouette] ?? garment.silhouette}</span>
                      <span>{garment.season.map((season) => seasonLabels[season] ?? season).join("・")}</span>
                      {garment.groupCode && <span>{garment.groupCode}</span>}
                    </div>
                    <div className="card-actions">
                      <button type="button" onClick={() => setEditingGarment(garmentDraft(garment))}>編集</button>
                      <button type="button" onClick={() => void toggleAvailability(garment)} disabled={busy}>{garment.available ? "着用不可にする" : "着用可能に戻す"}</button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {view === "history" && (
          <section className="page-section">
            <div className="page-title-row">
              <div>
                <span className="section-kicker">OUTFIT LOG</span>
                <h1>着用履歴</h1>
                <p>修正内容は次の提案と10日ルールにすぐ反映されます。</p>
              </div>
              <button className="add-button" type="button" onClick={() => openHistory()}>＋ 履歴を追加</button>
            </div>
            {data.history.length === 0 ? (
              <EmptyState icon="○" title="まだ履歴がありません" body="おすすめから「これを着る」を押すと、ここに記録されます。" />
            ) : (
              <div className="history-list">
                {data.history.map((entry) => {
                  const top = garmentById.get(entry.topId);
                  const bottom = garmentById.get(entry.bottomId);
                  return (
                    <article className="history-card" key={entry.id}>
                      <div className="history-date"><strong>{entry.date.slice(8)}</strong><span>{formatDate(entry.date).replace(/.*月/, "")}</span></div>
                      <div className="history-card__body">
                        <span className="history-full-date">{formatDate(entry.date)}</span>
                        <strong>{top?.name ?? "削除済みトップス"}</strong>
                        <span>{bottom?.name ?? "削除済みボトムス"}</span>
                        <small>条件: {conditionLabels[entry.context] ?? entry.context}{entry.recommendationRank ? ` ・ 提案${entry.recommendationRank}位` : ""}</small>
                        {entry.temperatureHigh !== null && (
                          <small>天気: 最高 {entry.temperatureHigh}℃ / 最低 {entry.temperatureLow ?? "—"}℃ / 湿度 {entry.humidity ?? "—"}%</small>
                        )}
                      </div>
                      <div className="history-actions">
                        <button type="button" onClick={() => openHistory(entry)}>編集</button>
                        <button type="button" onClick={() => void removeHistory(entry)}>削除</button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {view === "settings" && (
          <section className="page-section settings-page">
            <div className="page-title-row">
              <div>
                <span className="section-kicker">WEATHER SETTINGS</span>
                <h1>地域設定</h1>
                <p>毎日の天気を取得する市区町村を登録します。日本国内の地域を検索できます。</p>
              </div>
            </div>

            <section className="current-location" aria-label="現在の登録地域">
              <span className="section-kicker">CURRENT LOCATION</span>
              <div>
                <strong>{data.settings.locationName}</strong>
                <span>{[data.settings.admin1, data.settings.country].filter(Boolean).join(" / ")}</span>
              </div>
              <small>この地域の当日予報をコーデ評価に使用します。</small>
            </section>

            <form className="location-search" onSubmit={(event) => void searchLocations(event)}>
              <label htmlFor="location-query">市区町村を検索</label>
              <div>
                <input
                  id="location-query"
                  value={locationQuery}
                  onChange={(event) => setLocationQuery(event.target.value)}
                  placeholder="例：新宿区、横浜市、大阪市"
                  autoComplete="address-level2"
                />
                <button type="submit" disabled={searchingLocations}>
                  {searchingLocations ? "検索中…" : "検索"}
                </button>
              </div>
              <small>候補をタップすると、その地域を保存して天気を更新します。</small>
            </form>

            {locationResults.length > 0 && (
              <div className="location-results" aria-label="地域の検索結果">
                {locationResults.map((location) => (
                  <button
                    type="button"
                    key={location.id}
                    onClick={() => void saveLocation(location)}
                    disabled={savingLocationId !== null}
                  >
                    <span>
                      <strong>{location.name}</strong>
                      <small>{[location.admin1, location.country].filter(Boolean).join(" / ")}</small>
                    </span>
                    <span aria-hidden="true">
                      {savingLocationId === location.id ? "保存中…" : "選択 →"}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="settings-note">
              <strong>天気が取得できないとき</strong>
              <p>天候による加点・減点だけを外し、色・シルエット・履歴のルールで通常どおり提案します。</p>
            </div>
          </section>
        )}
      </main>

      <nav className="bottom-nav" aria-label="メインメニュー">
        <button type="button" className={view === "today" ? "is-selected" : ""} onClick={() => setView("today")}><span aria-hidden="true">◐</span><strong>今日</strong></button>
        <button type="button" className={view === "closet" ? "is-selected" : ""} onClick={() => setView("closet")}><span aria-hidden="true">◇</span><strong>クローゼット</strong></button>
        <button type="button" className={view === "history" ? "is-selected" : ""} onClick={() => setView("history")}><span aria-hidden="true">◷</span><strong>履歴</strong></button>
        <button type="button" className={view === "settings" ? "is-selected" : ""} onClick={() => setView("settings")}><span aria-hidden="true">⌖</span><strong>地域</strong></button>
      </nav>

      {toast && <div className="toast" role="status">✓ {toast}</div>}

      {wearCandidate && (
        <div className="modal-backdrop" role="presentation">
          <section className="modal" role="dialog" aria-modal="true" aria-labelledby="wear-title">
            <button className="modal-close" type="button" onClick={() => setWearCandidate(null)} aria-label="閉じる">×</button>
            <span className="section-kicker">CONFIRM OUTFIT</span>
            <h2 id="wear-title">今日のコーデに<br />記録しますか？</h2>
            <div className="confirm-outfit">
              <ColorSwatch color={wearCandidate.garment.primaryColor} large />
              <div><strong>{wearCandidate.garment.name}</strong><span>{garmentById.get(selectedBottomId ?? "")?.name}</span></div>
            </div>
            {todayHistory && <p className="overwrite-note">今日はすでに記録があります。確定すると今日の記録を上書きします。</p>}
            <button className="primary-button" type="button" onClick={() => void confirmWear()} disabled={busy}>{busy ? "保存中…" : "このコーデを記録する"}</button>
            <button className="secondary-button" type="button" onClick={() => setWearCandidate(null)}>キャンセル</button>
          </section>
        </div>
      )}

      {editingGarment && (
        <div className="modal-backdrop" role="presentation">
          <section className="modal modal--form" role="dialog" aria-modal="true" aria-labelledby="garment-title">
            <button className="modal-close" type="button" onClick={() => setEditingGarment(null)} aria-label="閉じる">×</button>
            <span className="section-kicker">WARDROBE ITEM</span>
            <h2 id="garment-title">{editingGarment.id ? "衣類を編集" : "新しい服を登録"}</h2>
            <div className="form-grid">
              <label className="field field--full"><span>名前 *</span><input value={editingGarment.name} onChange={(event) => setEditingGarment({ ...editingGarment, name: event.target.value })} placeholder="例: 白オーバーサイズT" /></label>
              <label className="field"><span>種類</span><select value={editingGarment.type} onChange={(event) => {
                const type = event.target.value as "top" | "bottom";
                setEditingGarment({ ...editingGarment, type, category: categoryOptions[type][0][0], sleeveType: type === "top" ? "short" : "none" });
              }}><option value="top">トップス</option><option value="bottom">ボトムス</option></select></label>
              <label className="field"><span>カテゴリ</span><select value={editingGarment.category} onChange={(event) => setEditingGarment({ ...editingGarment, category: event.target.value })}>{categoryOptions[editingGarment.type].map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
              {editingGarment.type === "top" && <label className="field"><span>袖丈</span><select value={editingGarment.sleeveType} onChange={(event) => setEditingGarment({ ...editingGarment, sleeveType: event.target.value as "short" | "long" })}><option value="short">半袖</option><option value="long">長袖</option></select></label>}
              <label className="field"><span>メインカラー</span><select value={editingGarment.primaryColor} onChange={(event) => setEditingGarment({ ...editingGarment, primaryColor: event.target.value })}>{colorOptions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
              <label className="field"><span>シルエット</span><select value={editingGarment.silhouette} onChange={(event) => setEditingGarment({ ...editingGarment, silhouette: event.target.value })}>{silhouetteOptions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
              <label className="field"><span>フィット</span><select value={editingGarment.fit} onChange={(event) => setEditingGarment({ ...editingGarment, fit: event.target.value })}>{fitOptions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
              <label className="field"><span>厚み</span><select value={editingGarment.thickness} onChange={(event) => setEditingGarment({ ...editingGarment, thickness: event.target.value })}><option value="thin">薄手</option><option value="medium">普通</option><option value="thick">厚手</option><option value="unknown">未設定</option></select></label>
              <label className="field field--full"><span>既存グループコード</span><input value={editingGarment.groupCode ?? ""} onChange={(event) => setEditingGarment({ ...editingGarment, groupCode: event.target.value })} placeholder="例: Gr-A2（任意）" /></label>
              <fieldset className="field field--full style-field"><legend>スタイル</legend><div className="style-toggle-grid">{styleOptions.map(([value, label]) => {
                const selected = editingGarment.styleTags.includes(value);
                return <button type="button" key={value} className={selected ? "is-selected" : ""} onClick={() => setEditingGarment({ ...editingGarment, styleTags: selected ? editingGarment.styleTags.filter((tag) => tag !== value) : [...editingGarment.styleTags, value] })} aria-pressed={selected}>{label}</button>;
              })}</div></fieldset>
            </div>
            <button className="primary-button" type="button" onClick={() => void submitGarment()} disabled={busy || !editingGarment.name.trim()}>{busy ? "保存中…" : "保存する"}</button>
          </section>
        </div>
      )}

      {historyDraft && (
        <div className="modal-backdrop" role="presentation">
          <section className="modal modal--form" role="dialog" aria-modal="true" aria-labelledby="history-title">
            <button className="modal-close" type="button" onClick={() => setHistoryDraft(null)} aria-label="閉じる">×</button>
            <span className="section-kicker">OUTFIT LOG</span>
            <h2 id="history-title">着用履歴を{historyDraft.id ? "修正" : "追加"}</h2>
            <p className="modal-date">{historyDraft.date ? formatDate(historyDraft.date) : "日付未選択"}</p>
            <div className="form-grid">
              {!historyDraft.id && <label className="field field--full"><span>日付</span><input type="date" value={historyDraft.date} max={data.today} onChange={(event) => setHistoryDraft({ ...historyDraft, date: event.target.value })} /></label>}
              <label className="field field--full"><span>トップス</span><select value={historyDraft.topId} onChange={(event) => setHistoryDraft({ ...historyDraft, topId: event.target.value })}>{tops.map((top) => <option value={top.id} key={top.id}>{top.name}{top.available ? "" : "（着用不可）"}</option>)}</select></label>
              <label className="field field--full"><span>ボトムス</span><select value={historyDraft.bottomId} onChange={(event) => setHistoryDraft({ ...historyDraft, bottomId: event.target.value })}>{bottoms.map((bottom) => <option value={bottom.id} key={bottom.id}>{bottom.name}{bottom.available ? "" : "（着用不可）"}</option>)}</select></label>
              <label className="field field--full"><span>条件</span><select value={historyDraft.context} onChange={(event) => setHistoryDraft({ ...historyDraft, context: event.target.value as Condition })}>{conditionOptions.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}</select></label>
            </div>
            <button className="primary-button" type="button" onClick={() => void submitHistoryDraft()} disabled={busy}>{busy ? "保存中…" : "履歴を保存する"}</button>
          </section>
        </div>
      )}
    </div>
  );
}
