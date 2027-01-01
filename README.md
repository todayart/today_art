# 오늘의 전시 (Today Art)

경기도에서 열리는 전시·공연·행사·교육 정보를 검색하고, 월별 달력으로 보는 웹 서비스입니다.

**배포 주소: https://today-art-lac.vercel.app**

- 화면: React 18 (Vercel)
- API: Django 5.2 (Azure App Service)
- 데이터: 경기도 공공데이터 Open API

## 주요 기능

| 화면 | 할 수 있는 일 |
|---|---|
| 홈 (`/`) | 검색어를 넣고 Enter 로 검색, 카테고리(전체·공연·행사·교육·전시) 고르기, 카드 넘겨 보기 |
| 목록 (`/list`) | 카테고리·날짜·검색어로 거르기, 최신순·임박순 정렬, 스크롤하면 8개씩 이어서 불러오기 |
| 상세 (`/list?title=...`) | 포스터, 기간, 시간, 참가비, 주최 기관, 전화번호, 홈페이지 주소 보기 |
| 달력 (`/calendar`) | 1~12월별로 시작(OPEN)하는 행사와 끝나는(CLOSE) 행사 보기 |

- 테마 6종(기본, 핑크, 화이트, 다크, 다크 그린, 다크 네이비)을 고를 수 있고, 고른 테마는 브라우저에 저장됩니다.
- 화면 너비가 768px 이하이면 모바일용 메뉴, 상세, 달력 화면으로 바뀝니다.
- 검색어, 카테고리, 날짜, 정렬은 주소의 쿼리 문자열에 남습니다.
- 홈과 목록에는 오늘 진행 중인 행사만 나옵니다.

회원, 찜, 정보 메뉴와 상세 화면의 지도 버튼은 자리만 있고 아직 동작하지 않습니다.

## 기술 스택

버전은 `frontend/package.json`, `requirements.txt`, 워크플로 파일에 적힌 값입니다.

| 영역 | 기술 | 버전 |
|---|---|---|
| 프런트엔드 | React | ^18.3.1 |
| | React Router (`react-router-dom`) | ^6.30.1 |
| | Create React App (`react-scripts`) | ^5.0.1 |
| | react-datepicker / date-fns | ^8.4.0 / ^4.1.0 |
| 백엔드 | Python | 3.13 |
| | Django | 5.2.7 |
| | django-cors-headers | 4.6.0 |
| | Gunicorn / WhiteNoise | 23.0.0 / 6.8.2 |
| CI | Node.js | 22 |

## 구조

```text
브라우저 ── React 앱 (Vercel)
              │  GET /api/entries/, /api/calendar/
              ▼
           Django API (Azure App Service) ── 메모리 캐시 1시간
              │
              ▼
           경기도 공공데이터 Open API (openapi.gg.go.kr, GGCULTUREVENTSTUS)
```

백엔드는 공공 API 에서 최대 200건을 받아 날짜 형식을 `YYYY-MM-DD` 로 맞추고 1시간 동안 메모리에 둡니다.
검색, 필터, 정렬, 페이지 나누기는 이 데이터로 처리하므로 따로 만든 DB 테이블이 없습니다.

| 경로 | 내용 | 쿼리 |
|---|---|---|
| `GET /api/entries/` | 행사 목록 | `term`, `cate`, `startDate`, `endDate`, `sort`, `active`, `pIndex`, `pSize` |
| `GET /api/calendar/` | 월별 시작·종료 행사 제목 | 없음 |

```text
today_art/
├── backend/             Django 프로젝트
│   ├── apiapp/          API 뷰, 주소, 테스트
│   └── config/          설정
├── frontend/            React 프로젝트
│   ├── scripts/         테마 목록 검사·주입 스크립트
│   └── src/             pages, components, hooks, utils, contexts
├── .github/workflows/   CI 와 배포
└── requirements.txt     백엔드 패키지
```

## 내 PC 에서 돌리기

Python 3.13, Node.js 22, 공공데이터 API 인증키가 필요합니다. 아래 명령은 Windows PowerShell 기준입니다.
터미널 두 개를 열어 각각 저장소 루트에서 시작합니다.

### 1. 백엔드 (http://localhost:8000)

`backend/.env` 파일을 만들고 아래 이름으로 값을 넣습니다. 이 파일은 git 에 올라가지 않습니다.

| 이름 | 필요 | 설명 |
|---|---|---|
| `SECRET_KEY` | 예 | Django 비밀 키. 로컬에서는 임의의 문자열 |
| `OPEN_API_KEY` | 예 | 공공데이터 API 인증키. 없으면 서버는 뜨지만 목록이 비어 있음 |
| `DEBUG` | 아니요 | `True` 이면 디버그 모드. 기본값은 `False` |

```powershell
cd backend
py -3.13 -m venv dj_vv
.\dj_vv\Scripts\python.exe -m pip install -r ..\requirements.txt
.\dj_vv\Scripts\python.exe manage.py runserver
```

### 2. 프런트엔드 (http://localhost:3000)

```powershell
cd frontend
npm ci
npm start
```

API 주소를 바꾸려면 환경 변수 `REACT_APP_API_BASE_URL` 을 씁니다. 기본값은 `http://localhost:8000` 입니다.

`npm start` 와 `npm run build` 는 시작하면서 `public/index.html` 에 테마 목록을 써 넣습니다.
이미 써 넣은 파일로 다시 실행하면 오류로 멈추므로, 다시 실행하기 전에 `frontend` 폴더에서 파일을 되돌립니다.

```powershell
git restore public/index.html
```

### 3. 검사

| 폴더 | 명령 | 하는 일 |
|---|---|---|
| `backend` | `.\dj_vv\Scripts\python.exe manage.py test` | API 테스트 |
| `frontend` | `npm run check:themes` | 테마 목록 형식과 중복 검사 |
| `frontend` | `npm run build` | 배포용 빌드 |

## CI 와 배포

- **`main` 에 push**: 바뀐 경로에 따라 백엔드는 Azure, 프런트엔드는 Vercel 로 배포합니다. `backend/`·`frontend/`·`requirements.txt` 밖의 파일(루트 문서 등)만 바뀌면 배포하지 않습니다.
- **`main`·`develop` 대상 PR, `develop`·`feat/**`·`fix/**` 등에 push**: Django 검사, 테마 검사, 프런트엔드 빌드를 하고 Vercel 프리뷰 배포를 요청합니다.

인증 방식과 설정 절차는 [워크플로 문서](.github/workflows/README.md)에 있습니다.

## 더 읽을 곳

- [배포 워크플로 설명](.github/workflows/README.md)
- [화면 기능별 확인 방법](.claude/skills/verify-today-art/features/README.md)
- [경기데이터드림](https://data.gg.go.kr) (공공데이터 포털)
