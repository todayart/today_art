// src/hooks/useInfiniteEntries.js

/**
 * 무한 스크롤을 위한 엔트리 목록 훅
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cacheKey, fetchEntriesPaged, readCache, writeCache } from "utils/api";
import { getStaleAt } from "utils/fetchData";

export function useInfiniteEntries({ qs, pageSize = 8, enabled = true }) {
  const key = useMemo(() => cacheKey(qs, pageSize), [qs, pageSize]);
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [staleAt, setStaleAt] = useState(null);
  const abortRef = useRef(null);

  // 중복 제거 키: URL 있으면 URL, 없으면 TITLE
  const uniqKey = (e) => e.URL || e.TITLE;

  // 초기화 & 캐시 히트 적용
  useEffect(() => {
    const hit = readCache(key);
    if (hit) {
      setItems(hit.items || []);
      setPage(hit.meta?.nextPage ?? hit.pageLoaded + 1 ?? 2);
      setHasMore(hit.meta?.hasMore ?? true);
      setStaleAt(hit.meta?.staleAt ?? null);
      setError(null);
      return;
    }
    // 캐시 미스면 빈 상태로 1페이지부터
    setItems([]);
    setPage(1);
    setHasMore(true);
    setStaleAt(null);
    setError(null);
  }, [key]);

  const fetchPage = useCallback(
    async (targetPage) => {
      if (!enabled || loading || !hasMore) return;
      setLoading(true);
      setError(null);

      abortRef.current?.abort();
      const ac = new AbortController();
      abortRef.current = ac;

      try {
        const res = await fetchEntriesPaged({
          qs,
          page: targetPage,
          pageSize,
          signal: ac.signal,
        });

        const next = res.results ?? [];
        setItems((prev) => {
          const map = new Map(prev.map((e) => [uniqKey(e), e]));
          for (const e of next) map.set(uniqKey(e), e);
          const merged = Array.from(map.values());
          // 캐시 업데이트
          writeCache(key, {
            items: merged,
            pageLoaded: targetPage,
            meta: {
              total: res.total ?? merged.length,
              pageSize,
              hasMore:
                res.hasMore ?? merged.length < (res.total ?? merged.length),
              nextPage: res.nextPage ?? (res.hasMore ? targetPage + 1 : null),
              staleAt: getStaleAt(res),
            },
          });
          return merged;
        });

        setStaleAt(getStaleAt(res));
        setHasMore(res.hasMore ?? !!res.nextPage);
        setPage(res.nextPage ?? (res.hasMore ? targetPage + 1 : targetPage));
      } catch (err) {
        if (err.name !== "AbortError") setError(err);
      } finally {
        setLoading(false);
      }
    },
    [qs, pageSize, enabled, hasMore, loading, key]
  );

  // 첫 로드 시 1페이지 자동 로드(캐시 미스일 때만 필요)
  useEffect(() => {
    console.log("useInfiniteEntries: Initial fetch for page 1");
    const hit = readCache(key);
    // 오류가 난 뒤에는 저절로 다시 부르지 않는다(끝없이 되풀이됨). 다시 시도는 loadMore로 한다.
    if (!hit && enabled && !error)
      fetchPage(1).then(() => {
        console.log("useInfiniteEntries: Initial fetch completed");
      });
  }, [key, enabled, error, fetchPage]);

  // IO 구현
  // 센티널은 lazy 로드되는 ListContent 안에 있어, 이 훅의 effect보다 늦게 마운트될 수 있다.
  // ref 객체(useRef)는 마운트돼도 effect를 다시 돌리지 않으므로(캐시 히트로 fetch가 없으면 특히)
  // callback ref로 노드를 state에 담아, 노드가 생기거나 바뀔 때 observer를 다시 붙인다.
  const [sentinelEl, sentinelRef] = useState(null);
  useEffect(() => {
    if (!enabled) return;
    const el = sentinelEl;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      const [it] = entries;
      if (it.isIntersecting && hasMore && !loading) fetchPage(page);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [enabled, sentinelEl, page, hasMore, loading, fetchPage]);

  return {
    items, // Array
    hasMore, // boolean
    loading, // boolean
    error, // any
    staleAt, // string | null: 지난 자료면 그 자료를 받은 시각
    loadMore: () => fetchPage(page),
    sentinelRef, // callback ref: <div ref={sentinelRef} />
    page,
  };
}
