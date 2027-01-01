// src/components/main/calendar/CalendarDesktopView.jsx
// 캘린더 데스크탑 뷰 컴포넌트

import CalendarHeader from "components/main/calendar/CalendarHeader";
import CalendarFixedCell from "components/main/calendar/CalendarFixedCell";
import CalendarStatus from "components/main/calendar/CalendarStatus";
import StaleNotice from "components/common/StaleNotice";

export default function CalendarDesktopView({
  exhibitions,
  monthsArray,
  yearNav,
  activeMonth,
  onHoverMonth,
  onLeaveMonth,
  loading,
  error,
  staleAt,
  onRetry,
}) {
  const isEmptyYear = Object.keys(exhibitions).length === 0;

  return (
    <>
      <CalendarHeader 
        activeMonth={activeMonth} 
        monthsArray={monthsArray} 
        yearNav={yearNav}
      />
      <StaleNotice staleAt={staleAt} />
      <section className="calendarBoard">
        <CalendarStatus 
          loading={loading} 
          error={error} 
          onRetry={onRetry} 
        />
        {!loading &&
          !error &&
          (isEmptyYear ? (
            <p className="calendarStatus">{yearNav.year}년 일정이 없습니다.</p>
          ) : (
            <CalendarFixedCell
              exhibitions={exhibitions}
              onHoverMonth={onHoverMonth}
              onLeaveMonth={onLeaveMonth}
              monthsArray={monthsArray}
            />
          ))}
      </section>
    </>
  );
}
