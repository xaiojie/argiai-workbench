export type DailyEditionType = "DAILY" | "WEEKLY" | "TOPIC";

export type DailySourceItem = {
  position: number;
  title: string;
  summary: string;
  sourceName: string;
  sourceUrl: string;
  tags: string[];
  relatedRoute?: string;
};

export type PublishedDailyEdition = {
  slug: string;
  editionDate: string;
  editionType: DailyEditionType;
  headline: string;
  editorialNote: string;
  items: DailySourceItem[];
  publishedAt: string;
};

export type DailyEditionView = {
  edition: PublishedDailyEdition;
  previousSlug?: string;
  nextSlug?: string;
};

type HttpResult<T> = { success: boolean; msg?: string; data: T };

const API_BASE = import.meta.env.VITE_ARGIAI_DAILY_API_BASE ?? "/soar-api";

async function request<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { headers: { Accept: "application/json" } });
  let result: HttpResult<T>;
  try {
    result = (await response.json()) as HttpResult<T>;
  } catch {
    throw new Error("日报服务暂时没有返回可处理的结果");
  }
  if (!response.ok || result.success === false) {
    throw new Error(result.msg || "日报服务暂时不可用");
  }
  return result.data;
}

export const dailyApi = {
  listPublished: () => request<PublishedDailyEdition[]>("/argiai/m/daily"),
  publishedDetail: (slug: string) =>
    request<DailyEditionView>(`/argiai/m/daily/${encodeURIComponent(slug)}`),
};
