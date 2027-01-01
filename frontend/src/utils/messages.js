const UPSTREAM_UNAVAILABLE_MESSAGE =
  "공공 데이터 서버에 문제가 있어 행사를 불러오지 못했습니다.";

export const ENTRY_NOT_FOUND_MESSAGE = "행사를 찾지 못했습니다.";

export function formatErrorMessage(error) {
  if (error?.code === "upstream_unavailable") {
    return UPSTREAM_UNAVAILABLE_MESSAGE;
  }
  const message =
    error && typeof error.message === "string" && error.message.trim()
      ? error.message
      : "알 수 없는 오류가 발생했습니다.";
  return `에러: ${message}`;
}
