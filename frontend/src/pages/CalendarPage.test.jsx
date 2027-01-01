import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import CalendarPage from "pages/CalendarPage";
import { ThemeProvider } from "contexts/themeContext";
import { ENDED, UPCOMING, YEAR, fakeFetch } from "testing/fakeBackend";

jest.mock("react-svg", () => ({ ReactSVG: () => null }));

const openCalendar = async (url, width = 1440) => {
  window.innerWidth = width;
  render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[url]}>
        <CalendarPage />
      </MemoryRouter>
    </ThemeProvider>
  );
  await waitFor(() =>
    expect(screen.queryByText("불러오는 중...")).not.toBeInTheDocument()
  );
};

beforeEach(() => {
  global.fetch = jest.fn(fakeFetch);
  jest.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

test("올해 달력에 다른 해의 일정이 보이지 않는다", async () => {
  await openCalendar("/calendar");
  expect(screen.queryByText(ENDED.TITLE)).not.toBeInTheDocument();
  expect(screen.queryByText(UPCOMING.TITLE)).not.toBeInTheDocument();
});

test("지난해로 넘기면 그 해의 일정이 제 달에 보이고, 다시 요청하지 않는다", async () => {
  await openCalendar("/calendar");
  fireEvent.click(screen.getByRole("button", { name: "이전 해 보기" }));

  expect(screen.getByText(String(YEAR - 1))).toBeInTheDocument();
  const [open, close] = screen.getAllByText(ENDED.TITLE);
  expect(open.closest("[id]")).toHaveAttribute("id", "11m-start");
  expect(close.closest("[id]")).toHaveAttribute("id", "12m-end");
  expect(screen.queryByText(UPCOMING.TITLE)).not.toBeInTheDocument();
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

test("자료가 있는 해를 벗어나는 단추는 눌리지 않는다", async () => {
  await openCalendar("/calendar");
  const next = screen.getByRole("button", { name: "다음 해 보기" });
  fireEvent.click(next);
  expect(screen.getByText(String(YEAR + 1))).toBeInTheDocument();
  expect(next).toBeDisabled();
});

test("일정이 없는 해는 빈 화면 대신 글을 보이고 돌아올 수 있다", async () => {
  await openCalendar(`/calendar?year=${YEAR}`);
  expect(screen.getByText(`${YEAR}년 일정이 없습니다.`)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "이전 해 보기" })).toBeEnabled();
});

test("폰에서 1월의 이전 달은 지난해 12월이다", async () => {
  await openCalendar(`/calendar?year=${YEAR}&month=1`, 390);
  fireEvent.click(screen.getByRole("button", { name: "01월 이전" }));
  expect(screen.getByText(String(YEAR - 1))).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "12월 이전" })).toBeInTheDocument();
});
