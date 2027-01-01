// utils/entryPeriod.js
// 행사 기간(BEGIN_DE, END_DE: "YYYY-MM-DD")을 오늘과 견주는 함수들

import { format } from "date-fns";

const today = () => format(new Date(), "yyyy-MM-dd");

export const isEnded = (entry) => Boolean(entry.END_DE) && entry.END_DE < today();

export const isOngoing = (entry) => entry.BEGIN_DE <= today() && !isEnded(entry);
