// src/pages/CalendarPage.jsx
// 캘린더 페이지 메인 컴포넌트

import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

// 뷰
import CalendarDesktopView from "components/main/calendar/CalendarDesktopView";
import CalendarMobileView from "components/main/calendar/CalendarMobileView";

// 유틸
import {
  getCurrentMonth,
  getCurrentYear,
  getMonths,
  getYearRange,
  groupByMonth,
} from "utils/calendar";

// 훅
import useMobile from "hooks/useMobile";
import useCalendarData from "hooks/useCalendarData";

import { getStaleAt } from "utils/fetchData";

const NO_ENTRIES = [];

/**
 * * 칸 id 규칙
 *  1m-start, 1m-end, 2m-start, 2m-end ... 12m-start, 12m-end로 설정되어 있음
 */

export default function CalendarPage() {
  // * 데스크톱
  // hover 활성화 상태
  const [activeMonth, setActiveMonth] = useState(null);

  // * 공통
  // 월 배열
  const months = getMonths();
  // 현재 디바이스가 모바일인지 여부
  const isMobile = useMobile();
  // 보고 있는 해와 달. 상세에서 뒤로 가기로 돌아왔을 때 같은 자리를 보이려고 주소에 둔다.
  const [searchParams, setSearchParams] = useSearchParams();
  const year = Number(searchParams.get("year")) || getCurrentYear();
  const selectedMonth = Number(searchParams.get("month")) || getCurrentMonth();
  const showMonth = (nextYear, nextMonth) =>
    setSearchParams({ year: nextYear, month: nextMonth }, { replace: true });
  // 0월은 지난해 12월, 13월은 다음 해 1월이다.
  const onChangeMonth = (next) => {
    if (next < 1) showMonth(year - 1, 12);
    else if (next > 12) showMonth(year + 1, 1);
    else showMonth(year, next);
  };

  // 캘린더 전시 데이터 가져오기 커스텀 훅
  const { data, loading, error, refetch } = useCalendarData();
  const entries = data.results ?? NO_ENTRIES;
  const exhibitions = useMemo(() => groupByMonth(entries, year), [entries, year]);
  const { minYear, maxYear } = useMemo(() => getYearRange(entries), [entries]);
  const yearNav = {
    year,
    hasPrevYear: year > minYear,
    hasNextYear: year < maxYear,
    onChangeYear: (next) => showMonth(next, selectedMonth),
  };

  const staleAt = error ? null : getStaleAt(data);

  return (
    <div className={`calendarPage${staleAt ? " calendarPage--stale" : ""}`}>
      {isMobile ? (
        <CalendarMobileView
          exhibitions={exhibitions}
          monthsArray={months}
          selectedMonth={selectedMonth}
          onChangeMonth={onChangeMonth}
          yearNav={yearNav}
          loading={loading}
          error={error}
          staleAt={staleAt}
          onRetry={refetch}
        />
      ) : (
        <CalendarDesktopView
          exhibitions={exhibitions}
          monthsArray={months}
          yearNav={yearNav}
          activeMonth={activeMonth}
          onHoverMonth={setActiveMonth}
          onLeaveMonth={() => setActiveMonth(null)}
          loading={loading}
          error={error}
          staleAt={staleAt}
          onRetry={refetch}
        />
      )}
    </div>
  );
}
