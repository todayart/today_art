// hooks/useCachedEntry.js
import { useEffect, useState } from "react";
import { fetchEntryByTitle } from "utils/api";

/**
 * 제목을 기반으로 로컬 캐시에서 엔트리를 검색하고, 없으면 API를 통해 가져옵니다.
 *
 * @returns {{ entry: Object|null, staleAt: string|null, error: Error|null }}
 */
export function useCachedEntryByTitle(title) {
  const [entry, setEntry] = useState(null);
  const [staleAt, setStaleAt] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!title) return;
    console.log("useCachedEntry called with title:", title);
    let isActive = true;
    setStaleAt(null);
    setError(null);

    const cacheKey = `entries:${title}`;
    const cached = sessionStorage.getItem(cacheKey);

    if (cached) {
      setEntry(JSON.parse(cached));
    } else {
      fetchEntryByTitle(title)
        .then(({ entry: data, staleAt: dataStaleAt }) => {
          if (!isActive || !data) return;
          // 이 캐시는 탭을 닫을 때까지 남으므로 지난 자료는 넣지 않는다.
          if (!dataStaleAt) {
            sessionStorage.setItem(cacheKey, JSON.stringify(data));
          }
          setEntry(data);
          setStaleAt(dataStaleAt);
        })
        .catch((err) => {
          if (isActive) setError(err);
        });
    }

    return () => {
      isActive = false;
    };
  }, [title]);

  return { entry, staleAt, error };
}
