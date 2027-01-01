// utils/calendar.js
// 캘린더 관련 유틸 함수들

import { format } from "date-fns";

const MONTHS = Array.from({ length: 12 }, (_, idx) => {
  const month = idx + 1;
  return { month, name: format(new Date(2000, idx, 1), "MMMM") };
});

// 월 배열을 반환하는 함수
export const getMonths = () => MONTHS;

// 현재 월(1~12)을 반환하는 함수
export const getCurrentMonth = () => new Date().getMonth() + 1;

// 현재 년도를 반환하는 함수
export const getCurrentYear = () => new Date().getFullYear();

// "YYYY-MM-DD"를 { year, month }로. 날짜가 아니면 null
const parseYearMonth = (date) => {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(date ?? "");
  return match && { year: Number(match[1]), month: Number(match[2]) };
};

/**
 * 그 해에 열거나 닫는 행사의 제목을 달력 칸 id별로 묶는다.
 * @returns {Object} { "1m-start": ["전시1", ...], "1m-end": ["전시2", ...] }
 */
export const groupByMonth = (entries, year) => {
  const cells = {};
  const add = (date, side, title) => {
    const parsed = parseYearMonth(date);
    if (parsed?.year !== year) return;
    const id = `${parsed.month}m-${side}`;
    (cells[id] ??= []).push(title);
  };
  entries.forEach(({ TITLE, BEGIN_DE, END_DE }) => {
    add(BEGIN_DE, "start", TITLE);
    add(END_DE, "end", TITLE);
  });
  return cells;
};

// 달력에서 넘겨 볼 수 있는 해의 처음과 끝. 올해는 일정이 없어도 들어간다.
export const getYearRange = (entries) => {
  const years = entries
    .flatMap(({ BEGIN_DE, END_DE }) => [BEGIN_DE, END_DE])
    .map((date) => parseYearMonth(date)?.year)
    .filter(Boolean)
    .concat(getCurrentYear());
  return { minYear: Math.min(...years), maxYear: Math.max(...years) };
};
