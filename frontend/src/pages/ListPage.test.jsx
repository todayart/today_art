import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ListPage from "pages/ListPage";
import { ThemeProvider } from "contexts/themeContext";
import {
  ENDED,
  ENDED_SEQUEL,
  ONGOING,
  UPCOMING,
  fakeFetch,
} from "testing/fakeBackend";

jest.mock("react-svg", () => ({ ReactSVG: () => null }));

const openDetail = (title) =>
  render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[`/list?title=${encodeURIComponent(title)}`]}>
        <ListPage />
      </MemoryRouter>
    </ThemeProvider>
  );

beforeEach(() => {
  sessionStorage.clear();
  global.fetch = jest.fn(fakeFetch);
  jest.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

const period = (entry) => `${entry.BEGIN_DE} ~ ${entry.END_DE}`;

test("끝난 행사의 상세가 뜨고 끝난 것임이 한 곳에 보인다", async () => {
  openDetail(ENDED.TITLE);
  expect(await screen.findByText(period(ENDED))).toBeInTheDocument();
  expect(screen.getAllByText("종료된 행사")).toHaveLength(1);
});

test("제목을 품은 다른 행사가 아니라 제목이 같은 행사를 보여준다", async () => {
  openDetail(ENDED.TITLE);
  expect(
    await screen.findByRole("heading", { name: ENDED.TITLE })
  ).toBeInTheDocument();
  expect(screen.queryByText(period(ENDED_SEQUEL))).not.toBeInTheDocument();
});

test.each([
  ["진행 중인", ONGOING],
  ["아직 시작하지 않은", UPCOMING],
])("%s 행사의 상세에는 종료 표시가 없다", async (_, entry) => {
  openDetail(entry.TITLE);
  expect(await screen.findByText(period(entry))).toBeInTheDocument();
  expect(screen.queryByText("종료된 행사")).not.toBeInTheDocument();
});

test("없는 행사면 찾지 못했다는 글과 돌아갈 단추를 보인다", async () => {
  openDetail("자료에 없는 행사");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "행사를 찾지 못했습니다."
  );
  expect(screen.getByRole("button", { name: "이전으로" })).toBeInTheDocument();
});
