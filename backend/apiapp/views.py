import requests
from django.conf import settings
from django.core.cache import cache
from django.http import JsonResponse
from django.views.decorators.http import require_GET
from datetime import date
from datetime import datetime

from . import entry_store

CACHE_KEY = "entries_all"
STALE_CACHE_KEY = "entries_stale"
STALE_TTL = 300  # 초

# 날짜 필드: 공공 API가 'YYYYMMDD'로 내려주는 경우가 있어 'YYYY-MM-DD'로 통일한다.
DATE_FIELDS = ("BEGIN_DE", "END_DE")


def _normalize_date(value):
    """
    'YYYYMMDD', 'YYYY-MM-DD', 'YYYY.MM.DD', 'YYYY/MM/DD' 를 'YYYY-MM-DD' 로 맞춘다.
    날짜로 해석할 수 없는 값은 그대로 돌려준다.
    """
    if not isinstance(value, str):
        return value
    digits = value.strip().replace("-", "").replace(".", "").replace("/", "")
    if len(digits) != 8 or not digits.isdigit():
        return value
    try:
        return datetime.strptime(digits, "%Y%m%d").strftime("%Y-%m-%d")
    except ValueError:
        return value


def _normalize_entry(row):
    """필터·정렬·달력이 한 가지 날짜 형식만 다루도록 항목의 날짜 필드를 통일한다."""
    entry = dict(row)
    for field in DATE_FIELDS:
        if field in entry:
            entry[field] = _normalize_date(entry[field])
    return entry


class UpstreamError(Exception):
    """공공 API에서 쓸 자료를 못 받았다. 문장에 URL(인증키)을 넣지 않는다."""


def _fetch_entries():
    """
    공공 API에서 전체 목록을 받아온다. 검색·기간·카테고리 조건은 보내지 않으므로
    0건은 '검색 결과 없음'이 아니라 공공 API의 이상이다.
    """
    url = (
        f"https://openapi.gg.go.kr/GGCULTUREVENTSTUS"
        f"?Key={settings.API_KEY}"
        "&Type=json"
        "&pIndex=1"
        "&pSize=200"
    )
    try:
        resp = requests.get(url, timeout=5)
        resp.raise_for_status()
        data = resp.json()
    except (requests.RequestException, ValueError) as e:
        # requests의 오류 문장에는 인증키가 든 URL이 들어 있어 종류와 상태 번호만 남긴다.
        status = getattr(getattr(e, "response", None), "status_code", None)
        raise UpstreamError(f"{type(e).__name__} (상태 {status})") from None

    try:
        raw = data.get("GGCULTUREVENTSTUS", [])
        if isinstance(raw, dict):
            rows = raw.get("row", [])
        elif isinstance(raw, list) and len(raw) > 1:
            rows = raw[1].get("row", [])
        else:
            rows = []
        entries = [_normalize_entry(row) for row in rows]
    except (AttributeError, TypeError, ValueError):
        raise UpstreamError("모르는 응답 꼴") from None
    if not entries:
        raise UpstreamError("받은 항목 0건")
    return entries


def _load_all_entries():
    """
    (entries, stale_since)를 돌려준다. 공공 API에서 제대로 받은 자료면 stale_since는 None,
    지난 자료면 그 자료를 받은 시각이다.

    1) 캐시에 있으면 그대로 쓴다.
    2) 없으면 공공 API를 부르고, 성공하면 1시간 캐시하고 파일로도 남긴다.
    3) 실패하면 마지막 성공 자료(없으면 씨앗)를 쓴다. 방문자마다 시간 넘김을 기다리지 않게
       STALE_TTL 동안은 공공 API를 다시 부르지 않는다.
    4) 지난 자료도 없으면 UpstreamError를 던진다.
    """
    entries = cache.get(CACHE_KEY)
    if entries is not None:
        print("캐시 있음: 캐시된 항목을 사용합니다.")
        return entries, None

    stale = cache.get(STALE_CACHE_KEY)
    if stale is not None:
        return stale

    print("캐시 미스: 외부 API에서 데이터를 가져오는 중입니다.")
    try:
        entries = _fetch_entries()
    except UpstreamError as e:
        print(f"API 요청 오류: {e}")
        stale = entry_store.load()
        if stale is None:
            raise
        print(f"{stale[1]}에 받은 지난 자료 {len(stale[0])}개를 사용합니다.")
        cache.set(STALE_CACHE_KEY, stale, timeout=STALE_TTL)
        return stale

    cache.set(CACHE_KEY, entries, timeout=3600)
    entry_store.save(entries)
    print(f"총 {len(entries)}개의 항목을 가져와 캐시했습니다.")
    return entries, None


def _stale_fields(stale_since):
    """지난 자료일 때만 응답에 더하는 칸. 정상 응답의 꼴은 바뀌지 않는다."""
    return {"stale": True, "fetchedAt": stale_since} if stale_since else {}


def _upstream_unavailable():
    return JsonResponse({"error": "upstream_unavailable"}, status=503)


@require_GET
def entries_api(request):
    """
    GET /api/entries/?term=...&startDate=...&endDate=...&sort=...&active=...
    
    1) _load_all_entries로 전체 리스트 확보
    2) 쿼리 파라미터(term, startDate, endDate, sort, active) 읽어옴
    3) term: title에 포함된 항목으로 필터
    4) startDate/endDate: 날짜 비교로 필터
    5) active=true: 오늘을 기준으로 현재 운영 중인 데이터만 필터 (BEGIN_DE <= today <= END_DE)
    6) sort: 'begin' 또는 '-begin' 형태로 오름/내림차순 정렬
    7) {[...filtered & sorted...] } 형태로 JSON 응답
    """
    try:
        qs, stale_since = _load_all_entries()
    except UpstreamError:
        return _upstream_unavailable()

    # 0) 파라미터
    term  = (request.GET.get("term") or "").strip().lower()
    start = request.GET.get("startDate")
    end   = request.GET.get("endDate")
    sort  = request.GET.get("sort")         # 예: "BEGIN_DE" or "-BEGIN_DE" or "TITLE"
    cate  = (request.GET.get("cate") or "").strip().lower()
    active = (request.GET.get("active") or "true").strip().lower()
    p_index = int(request.GET.get("pIndex", 1))   # 1-base
    p_size  = int(request.GET.get("pSize", 8))    # 기본 8

    # 1) 검색
    if term:
        qs = [e for e in qs if term in e.get("TITLE", "").lower()]

    # 2) 운영중 필터
    if active in ("true", "1"):
        today = date.today().strftime("%Y-%m-%d")
        qs = [e for e in qs if e.get("BEGIN_DE", "") <= today <= e.get("END_DE", "")]

    # 3) 기간 필터
    if start:
        qs = [e for e in qs if e.get("BEGIN_DE","") >= start]
    if end:
        qs = [e for e in qs if e.get("END_DE","") <= end]
    if start and end:
        qs = [e for e in qs if start >= e.get("BEGIN_DE","") and e.get("END_DE","") <= end]

    # 4) 카테고리
    if cate:
        qs = [e for e in qs if cate in e.get("CATEGORY_NM", "").lower()]

    # 5) 정렬(반드시 결정적이여야 오류가 없음)
    if sort:
        reverse = sort.startswith("-")
        key = sort.lstrip("-").upper()
        from datetime import datetime
        def sort_key(e):
            v = e.get(key, "")
            if isinstance(v, str) and len(v) == 10:
                try:
                    return datetime.strptime(v, "%Y-%m-%d")
                except ValueError:
                    pass
            return v
        qs.sort(key=sort_key, reverse=reverse)
    else:
        # 기본 정렬(예: 시작일 내림차순)
        qs.sort(key=lambda e: e.get("BEGIN_DE",""), reverse=True)

    # 6) 페이징
    total = len(qs)
    start_idx = max((p_index - 1) * p_size, 0)
    end_idx   = start_idx + p_size
    page_items = qs[start_idx:end_idx]

    has_more = end_idx < total
    next_page = p_index + 1 if has_more else None

    return JsonResponse({
        "results": page_items,
        "total": total,
        "page": p_index,
        "pageSize": p_size,
        "hasMore": has_more,
        "nextPage": next_page,
        **_stale_fields(stale_since),
    }, safe=False, json_dumps_params={"ensure_ascii": False})

@require_GET
def calendar_api(request):
    try:
        qs, stale_since = _load_all_entries()
    except UpstreamError:
        return _upstream_unavailable()
    result = _stale_fields(stale_since)
    
    for entry in qs:
        title = entry.get("TITLE", "")
        
        # 처리: 시작일자 (BEGIN_DE)
        begin_str = entry.get("BEGIN_DE", "")
        if begin_str:
            try:
                begin_date = datetime.strptime(begin_str, "%Y-%m-%d")
                key = f"{begin_date.month}m-start"
                if key not in result:
                    result[key] = []
                result[key].append(title)
            except ValueError:
                pass  # 날짜 형식이 아니면 무시
        
        # 처리: 종료일자 (END_DE)
        end_str = entry.get("END_DE", "")
        if end_str:
            try:
                end_date = datetime.strptime(end_str, "%Y-%m-%d")
                key = f"{end_date.month}m-end"
                if key not in result:
                    result[key] = []
                result[key].append(title)
            except ValueError:
                pass  # 날짜 형식이 아니면 무시
                    
    return JsonResponse(result, safe=False, json_dumps_params={"ensure_ascii": False})
