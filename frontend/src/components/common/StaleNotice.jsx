/**
 * 공공 데이터 서버가 죽어 지난 자료를 보여줄 때 뜨는 알림 띠
 *
 * @param {{ staleAt?: string | null }} props
 * @param {string | null} [props.staleAt] - 보여주는 자료를 받은 시각(ISO). 없으면 아무것도 그리지 않는다
 */
export default function StaleNotice({ staleAt }) {
  if (!staleAt) return null;
  const [year, month, day] = staleAt.slice(0, 10).split("-").map(Number);
  return (
    <p className="staleNotice" role="status">
      공공 데이터 서버 문제로 {year}년 {month}월 {day}일 기준 자료를 보여 드립니다.
    </p>
  );
}
