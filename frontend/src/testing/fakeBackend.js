// 시험용 가짜 백엔드. 거르는 규칙은 backend/apiapp/views.py 와 같다
// (active 를 안 보내면 진행 중인 것만, term 은 제목 일부, 기본 8건, 시작일 내림차순).
import { format } from "date-fns";

export const YEAR = new Date().getFullYear();

const entry = (TITLE, BEGIN_DE, END_DE) => ({
  TITLE,
  BEGIN_DE,
  END_DE,
  CATEGORY_NM: "전시",
  URL: `https://example.invalid/${encodeURIComponent(TITLE)}-${BEGIN_DE}`,
  IMAGE_URL: "",
});

export const ONGOING = entry("진행 중 전시", `${YEAR - 1}-06-01`, `${YEAR + 1}-06-30`);
export const ENDED = entry("끝난 전시", `${YEAR - 1}-11-03`, `${YEAR - 1}-12-20`);
// 제목이 ENDED 를 품고, 목록에서 그보다 앞에 온다
export const ENDED_SEQUEL = entry("끝난 전시 앙코르", `${YEAR - 1}-12-01`, `${YEAR - 1}-12-24`);
export const UPCOMING = entry("다가올 전시", `${YEAR + 1}-01-05`, `${YEAR + 1}-02-05`);
const ENTRIES = [ONGOING, ENDED, ENDED_SEQUEL, UPCOMING];

const entriesApi = (params) => {
  const today = format(new Date(), "yyyy-MM-dd");
  const term = (params.get("term") || "").trim().toLowerCase();
  const size = Number(params.get("pSize") || 8);
  const found = ENTRIES.filter((e) => e.TITLE.toLowerCase().includes(term))
    .filter(
      (e) =>
        params.get("active") === "false" ||
        (e.BEGIN_DE <= today && today <= e.END_DE)
    )
    .sort((a, b) => b.BEGIN_DE.localeCompare(a.BEGIN_DE));
  return {
    results: found.slice(0, size),
    total: found.length,
    hasMore: found.length > size,
    nextPage: null,
  };
};

// 달만 묶고 해는 버리는 응답
const calendarApi = () => {
  const result = {};
  const add = (date, side, title) => {
    const key = `${Number(date.slice(5, 7))}m-${side}`;
    (result[key] = result[key] || []).push(title);
  };
  ENTRIES.forEach((e) => {
    add(e.BEGIN_DE, "start", e.TITLE);
    add(e.END_DE, "end", e.TITLE);
  });
  return result;
};

export const fakeFetch = async (input) => {
  const url = new URL(input);
  const body = url.pathname.startsWith("/api/calendar")
    ? calendarApi()
    : entriesApi(url.searchParams);
  return { ok: true, status: 200, json: async () => body };
};
