// utils/fetchData.js
// fetch 관련 함수가 저장되어 있습니다.

/**
 * 응답을 JSON으로 읽는다. 성공(2xx)이 아니면 던진다.
 * 백엔드가 준 오류 이름(예: "upstream_unavailable")은 error.code에 담는다.
 */
export const readJson = async (response) => {
  if (response.ok) return response.json();
  const body = await response.json().catch(() => null);
  const error = new Error(`서버 응답 오류 (HTTP ${response.status})`);
  error.code = body?.error;
  throw error;
};

/**
 * 지난 자료로 온 응답이면 그 자료를 받은 시각(ISO), 정상 자료면 null
 */
export const getStaleAt = (data) => (data?.stale ? data.fetchedAt : null);

/**
 * 지정된 URL에서 데이터를 비동기적으로 가져와 JSON으로 파싱하여 반환합니다.
 *
 * @async
 * @function fetchData
 * @param {string} url - 데이터를 가져올 URL입니다.
 * @param {Object} [options={}] - fetch 요청에 사용할 옵션 객체입니다.
 * @returns {Promise<any>} JSON 데이터를 포함하는 프로미스를 반환합니다.
 * @throws {Error} 네트워크 요청 실패 시 예외를 발생시킵니다.
 *
 * @example
 * fetchData('https://api.example.com/data')
 *   .then(data => {
 *     console.log('가져온 데이터:', data);
 *   })
 *   .catch(error => {
 *     console.error('데이터를 가져오는 중 오류 발생:', error);
 *   });
 */
export const fetchData = async (url, options = {}) => {
  try {
    console.log("FetchData Url :", url);
    const response = await fetch(url, options);
    const data = await readJson(response);
    console.log("FetchData Response:", data);
    return data;
  } catch (error) {
    console.error("네트워크 에러:", error);
    throw error;
  }
};
