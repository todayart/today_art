"""
공공 API가 마지막으로 성공했을 때의 자료를 파일로 남기고 다시 읽는다.

파일 꼴: {"fetchedAt": "2026-11-16T22:01:49+09:00", "entries": [...]}
저장한 파일이 없거나 깨졌으면 저장소에 실린 씨앗 자료(ENTRIES_SEED_PATH)를 쓴다.
"""

import json
import os
from datetime import datetime
from pathlib import Path

from django.conf import settings


def save(entries):
    """받은 자료를 저장한다. 디스크에 못 써도 응답은 나가야 하므로 오류를 던지지 않는다."""
    path = Path(settings.ENTRIES_STORE_PATH)
    # 프로세스마다 다른 임시 파일에 쓰고 바꿔치기해, 읽는 쪽이 반쯤 쓴 파일을 보지 않게 한다.
    temp = path.with_name(f"{path.name}.{os.getpid()}.tmp")
    payload = {
        "fetchedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "entries": entries,
    }
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        temp.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
        os.replace(temp, path)
    except OSError as e:
        print(f"마지막 성공 자료를 저장하지 못했습니다: {type(e).__name__}")


def load():
    """(entries, fetched_at)을 돌려준다. 쓸 자료가 하나도 없으면 None."""
    for path in (settings.ENTRIES_STORE_PATH, settings.ENTRIES_SEED_PATH):
        try:
            payload = json.loads(Path(path).read_text(encoding="utf-8"))
            entries, fetched_at = payload["entries"], payload["fetchedAt"]
        except (OSError, ValueError, KeyError, TypeError):
            continue
        if entries:
            return entries, fetched_at
    return None
