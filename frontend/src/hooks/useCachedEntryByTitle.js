// hooks/useCachedEntry.js
import { useEffect, useState } from "react";
import { fetchEntryByTitle } from "utils/api";

const LOADING = { entry: null, staleAt: null, error: null, notFound: false };

/**
 * 제목을 기반으로 로컬 캐시에서 엔트리를 검색하고, 없으면 API를 통해 가져옵니다.
 * 넷 다 비어 있으면 아직 불러오는 중입니다.
 *
 * @returns {{ entry: Object|null, staleAt: string|null, error: Error|null, notFound: boolean }}
 */
export function useCachedEntryByTitle(title) {
  const [state, setState] = useState(LOADING);

  useEffect(() => {
    if (!title) return;
    console.log("useCachedEntry called with title:", title);
    let isActive = true;

    const cacheKey = `entries:${title}`;
    const cached = sessionStorage.getItem(cacheKey);

    if (cached) {
      setState({ ...LOADING, entry: JSON.parse(cached) });
    } else {
      fetchEntryByTitle(title)
        .then(({ entry, staleAt }) => {
          if (!isActive) return;
          // 이 캐시는 탭을 닫을 때까지 남으므로 지난 자료는 넣지 않는다.
          if (entry && !staleAt) {
            sessionStorage.setItem(cacheKey, JSON.stringify(entry));
          }
          setState({ ...LOADING, entry, staleAt, notFound: !entry });
        })
        .catch((error) => {
          if (isActive) setState({ ...LOADING, error });
        });
    }

    return () => {
      isActive = false;
      // 다음 제목의 상세에 앞 행사가 남아 보이지 않게 비운다.
      setState(LOADING);
    };
  }, [title]);

  return state;
}
