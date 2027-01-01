"""공공 API가 죽었을 때 마지막 성공 자료로 버티는지 본다."""

import contextlib
import io
import json
import shutil
import tempfile
from datetime import date, datetime, timedelta
from pathlib import Path
from unittest.mock import Mock, patch

import requests
from django.conf import settings
from django.core.cache import cache
from django.test import SimpleTestCase, override_settings

FAKE_KEY = "test-secret-key-0123456789abcdef"
API_URL = f"https://openapi.gg.go.kr/GGCULTUREVENTSTUS?Key={FAKE_KEY}&Type=json"


def _row(title, begin_days, end_days, fmt="%Y%m%d"):
    today = date.today()
    return {
        "TITLE": title,
        "CATEGORY_NM": "전시",
        "BEGIN_DE": (today + timedelta(days=begin_days)).strftime(fmt),
        "END_DE": (today + timedelta(days=end_days)).strftime(fmt),
    }


def _json_response(payload):
    response = Mock(status_code=200)
    response.json.return_value = payload
    response.raise_for_status.return_value = None
    return response


def _ok(rows):
    return _json_response({"GGCULTUREVENTSTUS": [{"head": []}, {"row": rows}]})


def _bad_gateway():
    response = requests.Response()
    response.status_code = 502
    response.reason = "Bad Gateway"
    response.url = API_URL
    return response


def _block_page():
    response = requests.Response()
    response.status_code = 200
    response.url = API_URL
    response._content = "<html>보안 정책에 의해 차단 되었습니다</html>".encode()
    return response


FAILURES = {
    "시간 넘김": {"side_effect": requests.ReadTimeout(f"timed out: {API_URL}")},
    "연결 실패": {"side_effect": requests.ConnectionError(f"refused: {API_URL}")},
    "502": {"return_value": _bad_gateway()},
    "차단 쪽지": {"return_value": _block_page()},
    "오류 코드": {
        "return_value": _json_response(
            {"RESULT": {"CODE": "ERROR-290", "MESSAGE": "인증키가 유효하지 않습니다."}}
        )
    },
    "0건": {"return_value": _ok([])},
}


class FallbackTestCase(SimpleTestCase):
    def setUp(self):
        folder = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, folder, ignore_errors=True)
        self.store = folder / "store" / "last_good.json"
        self.seed = folder / "seed.json"
        overrides = override_settings(
            API_KEY=FAKE_KEY,
            ENTRIES_STORE_PATH=self.store,
            ENTRIES_SEED_PATH=self.seed,
        )
        overrides.enable()
        self.addCleanup(overrides.disable)
        cache.clear()
        self.addCleanup(cache.clear)

    def write_seed(self, rows):
        self.seed.write_text(
            json.dumps({"fetchedAt": "2026-11-16T22:01:49+09:00", "entries": rows}),
            encoding="utf-8",
        )

    def get(self, path="/api/entries/", params=None, **upstream):
        """공공 API의 응답을 정해 놓고 우리 API를 부른다."""
        with patch("apiapp.views.requests.get", **upstream) as self.upstream:
            with contextlib.redirect_stdout(io.StringIO()) as out:
                response = self.client.get(path, params or {})
        self.log = out.getvalue()
        return response

    def restart(self):
        """앱이 다시 뜬 것과 같다: 메모리 캐시만 사라진다."""
        cache.clear()


class StaleDataTests(FallbackTestCase):
    def test_last_good_data_survives_restart_for_every_failure(self):
        for name, failure in FAILURES.items():
            with self.subTest(name):
                self.restart()
                self.get(return_value=_ok([_row("진행중", -3, 3)]))
                self.restart()
                data = self.get(**failure).json()
                self.assertEqual([e["TITLE"] for e in data["results"]], ["진행중"])
                self.assertIs(data["stale"], True)
                age = datetime.now().astimezone() - datetime.fromisoformat(data["fetchedAt"])
                self.assertLess(abs(age), timedelta(minutes=1))

    def test_seed_is_used_when_nothing_was_saved(self):
        self.write_seed([_row("씨앗", -3, 3, "%Y-%m-%d")])
        data = self.get(**FAILURES["시간 넘김"]).json()
        self.assertEqual([e["TITLE"] for e in data["results"]], ["씨앗"])
        self.assertEqual(data["fetchedAt"], "2026-11-16T22:01:49+09:00")

    def test_saved_data_wins_over_seed(self):
        self.write_seed([_row("씨앗", -3, 3, "%Y-%m-%d")])
        self.get(return_value=_ok([_row("저장", -3, 3)]))
        self.restart()
        data = self.get(**FAILURES["502"]).json()
        self.assertEqual([e["TITLE"] for e in data["results"]], ["저장"])
        self.assertIs(data["stale"], True)

    def test_broken_saved_file_falls_back_to_seed(self):
        self.write_seed([_row("씨앗", -3, 3, "%Y-%m-%d")])
        self.store.parent.mkdir(parents=True)
        for broken in ("", "{", "[]", '{"entries": []}'):
            with self.subTest(broken):
                self.restart()
                self.store.write_text(broken, encoding="utf-8")
                data = self.get(**FAILURES["502"]).json()
                self.assertEqual([e["TITLE"] for e in data["results"]], ["씨앗"])

    def test_ended_events_are_not_shown_as_ongoing(self):
        self.write_seed(
            [
                _row("진행중", -3, 3, "%Y-%m-%d"),
                _row("어제 끝남", -30, -1, "%Y-%m-%d"),
                _row("오늘 끝", -30, 0, "%Y-%m-%d"),
            ]
        )
        data = self.get(**FAILURES["502"]).json()
        self.assertEqual({e["TITLE"] for e in data["results"]}, {"진행중", "오늘 끝"})

    def test_calendar_shows_stale_data_with_notice(self):
        self.write_seed([_row("씨앗", -3, 3, "%Y-%m-%d")])
        data = self.get("/api/calendar/", **FAILURES["502"]).json()
        self.assertIs(data.pop("stale"), True)
        self.assertEqual(data.pop("fetchedAt"), "2026-11-16T22:01:49+09:00")
        self.assertEqual([t for names in data.values() for t in names], ["씨앗", "씨앗"])

    def test_failure_is_remembered_so_visitors_do_not_wait_each_time(self):
        self.write_seed([_row("씨앗", -3, 3, "%Y-%m-%d")])
        self.get(**FAILURES["시간 넘김"])
        data = self.get(**FAILURES["시간 넘김"]).json()
        self.assertEqual(self.upstream.call_count, 0)
        self.assertIs(data["stale"], True)

    def test_recovery_replaces_stale_data(self):
        self.write_seed([_row("씨앗", -3, 3, "%Y-%m-%d")])
        self.assertIs(self.get(**FAILURES["502"]).json()["stale"], True)
        self.restart()  # 실패를 기억하는 시간이 지난 것과 같다
        data = self.get(return_value=_ok([_row("새 자료", -3, 3)])).json()
        self.assertEqual([e["TITLE"] for e in data["results"]], ["새 자료"])
        self.assertNotIn("stale", data)


class NoDataTests(FallbackTestCase):
    def test_no_data_is_an_error_not_an_empty_list(self):
        for path in ("/api/entries/", "/api/calendar/"):
            for name, failure in FAILURES.items():
                with self.subTest(path=path, failure=name):
                    response = self.get(path, **failure)
                    self.assertEqual(response.status_code, 503)
                    self.assertEqual(response.json()["error"], "upstream_unavailable")

    def test_retry_reaches_upstream_again(self):
        self.get(**FAILURES["502"])
        data = self.get(return_value=_ok([_row("살아남", -3, 3)])).json()
        self.assertEqual(data["total"], 1)


class HealthyTests(FallbackTestCase):
    def test_fresh_responses_keep_their_old_shape(self):
        ok = {"return_value": _ok([_row("진행중", -3, 3)])}
        self.assertEqual(
            set(self.get(**ok).json()),
            {"results", "total", "page", "pageSize", "hasMore", "nextPage"},
        )
        calendar = self.get("/api/calendar/", **ok).json()
        self.assertTrue(all(k.endswith(("m-start", "m-end")) for k in calendar))

    def test_filter_with_no_match_is_an_empty_result_not_a_failure(self):
        """거르는 일은 받은 뒤에 우리가 한다. 거른 결과 0건은 공공 API의 실패가 아니다."""
        ok = {"return_value": _ok([_row("진행중", -3, 3)])}
        for params in (
            {"term": "없는 검색어"},
            {"cate": "없는 카테고리"},
            {"startDate": "2999-01-01", "endDate": "2999-12-31"},
        ):
            with self.subTest(params):
                self.restart()
                response = self.get(params=params, **ok)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()["total"], 0)
                self.assertNotIn("stale", response.json())
                # 공공 API에는 조건을 보내지 않는다.
                self.assertNotIn("2999", str(self.upstream.call_args))
                self.assertNotIn("없는", str(self.upstream.call_args))

    def test_unwritable_store_does_not_break_the_response(self):
        self.store.parent.write_text("폴더 자리에 파일이 있다", encoding="utf-8")
        data = self.get(return_value=_ok([_row("진행중", -3, 3)])).json()
        self.assertEqual(data["total"], 1)


class SecretTests(FallbackTestCase):
    def test_api_key_never_reaches_the_log(self):
        self.write_seed([_row("씨앗", -3, 3, "%Y-%m-%d")])
        for name, failure in FAILURES.items():
            with self.subTest(name):
                self.restart()
                self.get(**failure)
                self.assertNotEqual(self.log, "")
                self.assertNotIn(FAKE_KEY, self.log)


class BundledSeedTests(SimpleTestCase):
    def test_bundled_seed_is_usable_and_clean(self):
        text = Path(settings.ENTRIES_SEED_PATH).read_text(encoding="utf-8")
        seed = json.loads(text)
        datetime.fromisoformat(seed["fetchedAt"])
        self.assertGreater(len(seed["entries"]), 0)
        for entry in seed["entries"]:
            self.assertRegex(entry["BEGIN_DE"], r"^\d{4}-\d{2}-\d{2}$")
            self.assertRegex(entry["END_DE"], r"^\d{4}-\d{2}-\d{2}$")
        self.assertNotIn("@", text)
        if settings.API_KEY:
            self.assertNotIn(settings.API_KEY, text)
