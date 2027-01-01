// src/components/main/calendar/YearNav.jsx
// 캘린더 헤더의 연도와 해 이동 버튼

import SvgButton from "components/common/SvgButton";
import calendarArrow from "assets/common/mobile/calendarArrow.svg";

export default function YearNav({
  year,
  hasPrevYear,
  hasNextYear,
  onChangeYear,
}) {
  return (
    <div className="yearNav">
      <span className="currentYear" aria-live="polite">
        {year}
      </span>
      <SvgButton
        icon={calendarArrow}
        className="yearNavButton"
        aria-label="이전 해 보기"
        onClick={() => onChangeYear(year - 1)}
        disabled={!hasPrevYear}
      />
      <SvgButton
        icon={calendarArrow}
        className="yearNavButton reverse"
        aria-label="다음 해 보기"
        onClick={() => onChangeYear(year + 1)}
        disabled={!hasNextYear}
      />
    </div>
  );
}
