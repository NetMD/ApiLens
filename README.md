# ApiLens

**Spring Boot 운영자를 위한 가벼운 호출 추적 도구**
*A lightweight call-tracing tool for Spring Boot operators*

![Main](./screenshot/main.png)

---

## 소개 | About

ApiLens는 운영 중인 Spring Boot 애플리케이션의 호출 흐름(controller → service → repository → SQL)과
각 단계의 payload를 한 화면에서 보여주는 가벼운 추적 도구입니다. 코드 수정 없이 `-javaagent:` 옵션
한 줄로 동작하며, 한국 PII(주민등록번호·카드번호 등)를 기본으로 마스킹합니다.

Datadog·Pinpoint 같은 본격 APM의 대체재가 아닙니다 —
**운영자가 결재 없이 직접 깔고 싶은 작은 도구**가 목표입니다.

ApiLens shows the call flow (controller → service → repository → SQL) and the payload at each step
of a running Spring Boot application on a single screen. It attaches with one `-javaagent:` flag — no
code change — and masks Korean PII by default. It is not a full APM replacement like Datadog or
Pinpoint; it is **the small tool an operator wants to install themselves, without sign-off.**

---

## 왜 ApiLens인가 | Why ApiLens

Datadog는 비싸고, Pinpoint는 무겁고, Jaeger는 운영자가 쓰기 어렵습니다.
ApiLens는 그 사이의 좁은 자리, **"지금 이 요청이 어디서 느려졌고 무슨 값으로 DB에 갔는지"를
운영자가 30초 안에 확인하고 싶은 순간**을 위해 만들어졌습니다.

- **한국 SI 운영 환경 정조준** — MyBatis Mapper, HikariCP, MariaDB, air-gapped network까지 고려
- **운영자가 결재 없이 직접** — 단일 jar, 외부 의존 0, 부착은 JVM 옵션 한 줄
- **PII 마스킹 내장** — 요청·응답 본문의 주민번호·카드번호를 서버 저장 전에 자동으로 가림 (요청 경로는 가리지 않음 — [현재 한계](#현재-한계--current-limitations) 참조)
- **운영에서 검증** — 개발자가 자신의 운영 시스템에 직접 부착해 **60,000+ trace**를 흘리며
  호스트 영향을 일으키는 P0 이슈를 잡아낸 뒤 출시했습니다 ([CHANGELOG](./CHANGELOG.md) 참조)

This tool lives in the narrow gap between expensive APMs and heavy distributed tracers, tuned for the
moment a Korean SI operator wants to know — within 30 seconds — *where this request slowed down and
what value actually hit the database.* It has been dogfooded against a live production system
(60,000+ traces) before release.

---

## 주요 기능 | Features

| 기능 | 설명 |
|------|------|
| 🔌 무중단 부착 | 코드 수정 0줄. `-javaagent:` 한 줄로 부착 (ByteBuddy premain) |
| 🧭 노드 그래프 추적 | controller → service → repository → SQL 흐름을 mind-map 형태로 시각화 (gantt chart 아님) |
| 🌐 외부 호출 구간 | 앱이 바깥 HTTP 서버를 부르고 응답 머리(상태 코드)를 받기까지를 노드 그래프의 주황 노드로 표시 — 메서드 · 호스트:포트 · 경로 · 상태 코드. Spring Framework 6.2 · 7.0 의 RestClient · RestTemplate (v0.11+) |
| 📦 payload 캡처 | 각 노드의 요청/응답 본문 + JDBC 파라미터·결과셋을 단계별로 확인 |
| 🗂️ MyBatis 지원 | `@Mapper` 인터페이스 호출을 한 점(`MapperProxy`)으로 자동 추적 |
| 🛡️ PII 마스킹 내장 | 주민번호·카드번호·password/token 등 기본 룰을 server-side 에서 자동 마스킹 + 룰 관리 UI·라이브 프리뷰(룰마다 샘플에서 가린 곳의 수 · 결과 아래 「가려진 값 n곳」 · 바뀐 자리 강조) + 악성 정규식(ReDoS) 저장 차단 |
| 🔐 API Key 인증 (선택) | 관리·조회 API 에 `Authorization: Bearer` 토큰 검증 — 켜면 설정·삭제·조회를 보호, agent 적재(`/v1/spans`)는 면제. 미설정 시 무인증(v0.2 호환) |
| 🔴 에러 즉시 표시 | 끊긴 노드가 빨갛게 멈추고 바로 아래에 오류 상자(stack trace). 시작점에서 오류가 난 노드까지 이어진 선이 빨갛게 그려짐(오류 경로) |
| 🗂️ 3칸 패널 | Trace 상세에서 노드를 고르면 그래프 아래에 「속성」 · 「PAYLOAD IN」 · 「PAYLOAD OUT」 세 칸이 나란히 보임 (창 폭 1280px 이상은 세 칸 · 768px 이상은 두 칸 · 그보다 좁으면 한 칸씩 아래로) |
| 📊 응답시간 대시보드 | 시간축 산점도 + 서비스별 필터 + 상태 · 「들어온 요청만」 필터 + 이름 또는 주소 검색(차트 · 요약 숫자 · 아래 목록에 함께 걸림) + Live 모드. 목록은 최근 10건부터 보이고 [더 보기] 로 100건까지 펼침. 차트는 고른 시간 범위 전체를 그림 — 서버가 시간 칸마다 가장 느린 정상 요청 하나와 오류를 대표 점으로 골라 보내고, 차트 아래 범례 줄에 전체 건수와 그린 점 수가 늘 나옴 (v0.9+) · Live 1·5·10분 창에서 차트가 시계에 맞춰 흐름 (v0.8+ — 1분 창에서 가장 잘 보임) · Live 를 끄면 선택한 시간마다 한 칸씩 옆으로 넘어감 · [차트 일시 정지] (v0.8+) |
| 🔎 주소로 찾기 · 주소로 보기 | 들어온 요청을 `POST /api/orders/{id}` 같은 주소로 보여 주고 주소로 찾음. [주소] · [이름] 단추로 바꾸고 고른 쪽은 브라우저가 기억(처음에는 주소 · 주소가 없는 줄은 이름) — 목록 · 「끊긴 요청」 칸 · 차트 말풍선 · Trace 상세 제목에 함께 적용. 「들어온 요청만」을 켜면 예약 작업 · DB 작업이 맨 위인 기록이 빠짐(처음에는 꺼짐) (v0.13+ — agent 도 바꿔야 주소가 남음) |
| 🔢 대시보드 요약 숫자 | 차트 위에 고른 시간 범위의 「수집된 trace」 · 「오류」 · 「1초 넘김」(오류가 아니면서 1000ms 를 넘은 trace) 건수를 늘 보여 줌 — 차트에 찍힌 점 수가 아니라 범위 전체의 건수 |
| 🚨 끊긴 요청 칸 | 대시보드 차트 옆 「끊긴 요청」 칸에 그 범위의 오류 요청을 최근 것부터 4건까지 보여 주고, 누르면 Trace 상세로 이동 (조회가 실패하면 칸 안에서 다시 시도 · 차트 일시 정지 때 함께 멈춤) |
| ⚙️ 설정 페이지 | 보관 기간(기본 30일 — 초과 trace 는 매일 04:00 자동 정리)과 마스킹 룰을 브라우저에서 관리 — 「API Key」 · 「보관 기간」 · 「데이터 관리」 · 「마스킹 룰」 네 구역을 위 메뉴로 바로 찾아감 |
| 🖥️ 한 벌로 맞춘 화면 | 모든 화면이 같은 색 · 글꼴 · 어두운 위 띠를 쓰고, 상태는 색 · 모양 · 이름을 함께 씀 — 서비스 화면의 상태별 개수와 「상태 기준」 안내 · Setup 4단계 줄 · 데이터 관리의 「권하는 순서」(강제 아님) · 계측 분석의 빼기 전 · 뺀 뒤 값 나란히 |
| 🗜️ 같은 내용 한 번만 저장 | 같은 요청/응답 본문과 같은 SQL 원문을 저장소 전체에서 한 번만 담고 나머지는 가리키기 (v0.7+ — 화면에 보이는 값과 API 응답은 그대로. 얼마나 줄어드는지는 [현재 한계](#현재-한계--current-limitations) 참조) |
| 🧹 디스크 최적화 | 데이터를 지우지 않고 SQLite `VACUUM` 으로 DB 파일의 빈 공간을 회수 — 설정 페이지 버튼 (수동). 빈 공간이 많이 쌓인 날에는 밤 정리가 설정 페이지에 [최적화] 권고를 띄움 (v0.9+ — 서버 메모리의 판정이라 수집기를 다시 띄운 뒤 첫 밤 정리 전까지는 안 뜸) |
| 🌙 야간 자동 회수 | 야간 정리가 끝난 뒤 비어 있는 페이지를 정해진 몫만큼 반복해서 OS 에 돌려줌 (실행 전 디스크 여유를 스스로 확인하고, 모자라면 건너뛰고 로그만 남김) |
| 🧺 고아 기록 자동 정리 | 어느 흐름에도 붙지 못한 기록을 밤에 따로 도는 정리가 **이틀에 걸쳐 확인하고** 제거 (요약이 늦게 도착한 기록을 죽이지 않기 위한 유예). 실행 시각은 보관 기간 정리와 따로 설정 |
| 📈 적재·디스크 상태 상시 표시 | 버튼을 누르지 않아도 설정 페이지에서 적재 경합·요약 실패 누계와 **DB 크기·회수 가능한 빈 공간**을 확인 |
| ⏸️ 유지보수 모드 | 서비스를 멈추지 않고 수신만 잠시 끊어, 정리·최적화를 잠금 경합 없이 수행 (최대 30분 후 자동 재개) |
| 🎚️ 계측량 제어 | 잡음이 많은 패키지를 계측에서 빼는 JVM 옵션 (기본은 제외 없음 — 켜지 않으면 동작 동일) |
| 📡 계측 설정 원격 적용 | 서비스별 "원하는 계측 설정"을 server 에 저장하면 **JVM 재시작 없이** 적용 (안전을 위해 **줄이는 방향만** — 기준은 JVM 시작 옵션 값). MyBatis mapper 도 화면 이름 그대로 개별 제외 가능. 설정은 Services 의 [계측 설정] 화면에서 — API(curl)로도 가능 |
| 🚧 진입점 없는 흐름 차단 | 진입점(controller)이 아닌 곳에서 시작되려는 흐름을 만들지 않는 옵션 (**기본 꺼짐** — 켜면 진입점 밖에서 시작되는 흐름이 통째로 안 남는 대가. 배치 워커가 대표적인 예이고 메시지 소비자·기동 작업·요청에서 갈라진 별도 스레드도 포함) |
| 🔍 계측 분석 | 어느 클래스가 기록을 많이 만드는지 **세 잣대**(기록 수·본문 건수·본문 용량)로 보여 주고, 빼기 전에 **줄어드는 양과 흐름이 조각나는 정도를 함께** 계산 |
| 🏷️ agent 버전 표시 | 서비스 목록에서 각 서비스가 어떤 버전의 agent 로 도는지 확인 (agent 재시작 후 채워짐) |
| 📖 API 문서 자동화 | 코드에서 OpenAPI 스펙을 생성하고 `/swagger-ui` 를 단일 jar 에 임베드 — 문서가 코드와 어긋나지 않음 |
| 🧙 Setup 마법사 | 브라우저에서 옵션을 고르면 부착용 JVM 옵션 한 줄을 만들어 줌 |
| 📕 단일 jar 배포 | agent + collector + storage + UI 가 하나의 jar — 화면 글꼴도 jar 안에 있어 바깥 글꼴 서버에 접속하지 않음 |
| 🧩 표준 호환 | OpenTelemetry 호환 span 모델 · 계측된 요청 흐름의 trace/span ID 는 W3C Trace Context 형식(32/16자리 16진수) (`traceparent` 헤더 전파는 향후 예정 — 아래 [로드맵](#향후-예정--roadmap)) |

- **백엔드 | Backend**: Java 21 (21~27 호환) · Spring Boot 4.1 · SQLite + Flyway
- **에이전트 | Agent**: ByteBuddy + premain — 모든 의존성을 `io.apilens.agent.shaded.*` 로 relocate 하여 호스트 앱과 클래스 충돌 0
- **UI**: React + Vite + TypeScript (단일 jar 안에 임베드)

---

## 스크린샷 | Screenshots

**Setup Wizard** — 운영 중인 프로젝트에 손쉽게 적용하기 위한 4단계 마법사

| Step 1 | Step 2 | Step 3 | Step 4 |
|---|---|---|---|
| <img src="./screenshot/wizard_step1.png" alt="wizard step 1"> | <img src="./screenshot/wizard_step2.png" alt="wizard step 2"> | <img src="./screenshot/wizard_step3.png" alt="wizard step 3"> | <img src="./screenshot/wizard_step4.png" alt="wizard step 4"> |

**Dashboard** — 시간축 응답시간 산점도 + 서비스별 필터 + Live 모드

![Dashboard](./screenshot/dashboard.png)

**Trace Detail** — 노드 그래프(mind-map) + payload inspector(마스킹 적용) + 에러 시 stack trace

![Detail](./screenshot/detail.png)

> 위 대시보드 · Trace 상세 스크린샷은 지금 화면과 색 · 배치가 다릅니다(요약 숫자 · 「끊긴 요청」 칸 · 3칸 패널 · 주소 표시가 아직 안 보입니다). | The dashboard and trace detail screenshots above predate the current look.

---

## 빠른 시작 | Quick Start

```bash
# 1. ApiLens server 실행 (포트 8765 — 앱이 보통 쓰는 8080 회피, ./apilens.db 자동 생성)
java -jar apilens-server-<version>.jar

# 2. 브라우저로 열고 Setup wizard 따라가기
#    (server URL · service 이름 · 캡처 옵션을 고르면 부착용 JVM 옵션 한 줄을 만들어 줍니다)
open http://localhost:8765

# 3. 자기 Spring Boot 앱에 agent 부착 후 재기동
java -javaagent:/path/to/apilens-agent.jar \
     -Dapilens.server=http://localhost:8765 \
     -Dapilens.service.name=my-app \
     -jar my-app.jar

# 운영망에서는 localhost 대신 ApiLens server가 떠 있는 박스의 IP/hostname 을 적습니다.
#   -Dapilens.server=http://10.0.1.50:8765
```

첫 trace는 보통 **1~2초 안에** 대시보드에 나타납니다. 30초가 지나도 보이지 않으면
Setup wizard의 마지막 단계 안내(옵션 키 오타·네트워크 도달 가능성)를 다시 확인하세요.
agent jar는 server 를 실행할 때마다 `~/.apilens/` 에 자동으로 풀리며, Setup wizard가 절대경로 또는
다운로드 링크를 안내합니다.

> **server ≠ app 인 경우** (NAS·별도 박스에 ApiLens를 띄우는 일반적인 운영 구성):
> Setup wizard Step 4 에서 agent jar 다운로드 링크를 제공합니다. 사용자 앱이 있는 박스로
> jar를 내려받아 부착하세요.

Run the server, open the wizard in your browser, paste the generated `-javaagent:` line into your
app, and restart — the first trace usually appears within a second or two.

---

## 직접 빌드 | Build from Source

```bash
# 요구사항 | Requirements: JDK 21, Node 24+ (Gradle wrapper 포함) — 수집기 JDK 주의는 「현재 한계」 절 / collector JDK note: see Current Limitations

git clone https://github.com/NetMD/ApiLens.git
cd ApiLens

# UI 빌드 (선택 — 미빌드 시 server는 경고만 띄우고 정상 기동)
cd apilens-ui && npm ci && npm run build && cd ..

# 전체 빌드 (agent shadow jar + server bootJar + UI 임베드)
./gradlew clean build
```

산출물 | Output:
- `apilens-server/build/libs/apilens-server-<version>.jar` — 단일 배포 jar (server + UI)
- `apilens-agent/build/libs/apilens-agent-<version>.jar` — 사용자 앱에 부착하는 agent jar

---

## PII 마스킹 | PII Masking

server-side 마스킹 엔진이 모든 payload 를 **저장 전에** 기본 룰로 자동 마스킹합니다.
본문의 평문 PII가 ApiLens 저장소(SQLite)에 남지 않는 것이 설계 원칙입니다 (v0.1 내장, ingest 시 적용).
마스킹은 본문에만 걸립니다 — 들어온 요청과 외부 호출의 **경로**는 가려지지 않은 채 저장됩니다 ([현재 한계](#현재-한계--current-limitations) 참조).

**값 패턴 (regex) — 부분 마스킹**

| 룰 | 패턴 |
|---|---|
| 주민등록번호 | `\d{6}-?\d{7}` |
| 신용카드번호 | `\d{4}-?\d{4}-?\d{4}-?\d{4}` (16자리 / Luhn 검증은 향후 버전) |

**키 이름 (field name) — 값 전체 마스킹 (`***`)**

JSON payload 의 키 이름이 아래와 정확히 일치하면(대소문자 구분) 그 값을 통째로 가립니다.

| 그룹 | 마스킹되는 키 |
|---|---|
| password | `password` · `passwd` · `pwd` |
| token / secret | `token` · `secret` · `authorization` · `apikey` · `api_key` · `api-key` |

> ⚠️ **JDBC 파라미터 마스킹 한계 — 반드시 확인하세요**
>
> JDBC 파라미터는 **위치 번호를 키로** 캡처됩니다 (`{"1": "...", "2": "..."}`). 따라서
> 키 이름 기반 마스킹(password/token 등)은 **JDBC 단에서는 동작하지 않습니다.** 값 패턴
> 기반 룰(주민번호·카드번호)은 JDBC 단에서도 정상 마스킹됩니다.
>
> SQL 파라미터에 민감 값이 들어갈 가능성이 있다면, 캡처 자체를 끄는 것이 가장 안전합니다:
>
> ```
> -Dapilens.jdbc.capture-params=false   # JDBC 파라미터 캡처 비활성 (advice weaving 자체 skip)
> ```
>
> 컬럼 이름 추적 기반 보강은 agent 를 바꾸는 release 의 후보입니다 (시기 미정).

룰 추가/삭제·토글과 라이브 프리뷰는 v0.2 부터 설정 페이지(`/settings`)에서 제공됩니다.
default 룰 4종(주민번호·카드번호·password·token)은 삭제 불가이며 비활성 토글만 가능합니다.
룰 변경은 변경 이후 수집분부터 적용됩니다 (기존 저장 payload 의 재마스킹 없음).

---

## Agent 안전성 | Agent Safety

운영자가 agent에게 가장 먼저 묻는 질문은 "이거 붙였다가 우리 앱 죽는 거 아니냐"입니다.
ApiLens agent는 **호스트 앱 영향 0** 을 설계 목표로 삼았고, 실제 운영 환경 dogfooding을 통해
이를 검증·교정했습니다.

- **3중 방어** — advice의 try-catch silent drop + 직렬화 위험 클래스 차단 + 리소스 핸들 가드.
  agent 내부에서 무슨 일이 일어나도 예외가 호스트 호출 경로로 새지 않습니다.
- **의존성 격리** — 모든 라이브러리를 `io.apilens.agent.shaded.*` 로 relocate.
  호스트 앱의 ByteBuddy·Jackson 버전과 충돌하지 않습니다.
- **즉시 끄기** — 운영 중 의심스러우면 `-Dapilens.jdbc.capture-params=false` 또는
  agent 옵션 제거 후 재기동으로 추적을 즉시 중단할 수 있습니다.

실제 운영 시스템 dogfooding에서 발견한 호스트 영향 P0 이슈(예: 결과셋 캡처가 호스트 파일을
truncate, NULL 처리 분기가 호스트 기동을 막던 문제)는 **모두 v0.1.0 출시 전에 잡혔습니다.**
그 뒤 v0.12.0 agent 에서 호스트의 응답 · 파일 · 커넥션 풀을 건드릴 수 있는 결함을 더 찾아 v0.13.0 에서 고쳤습니다 —
**v0.12.0 이하를 쓰고 있으면 agent 를 바꾸세요.**
자세한 내역은 [CHANGELOG](./CHANGELOG.md)를 참조하세요.

---

## 인증 | Authentication (v0.3+)

기본은 **무인증**입니다 — 토큰을 설정하지 않으면 v0.2 와 똑같이 동작하므로 기존 환경이 그대로 호환됩니다. 관리·조회 API 를 보호하려면 server 기동 시 **API Key 토큰**을 설정하세요. 토큰을 켜면 `/v1/**` 관리·조회 API(설정·마스킹 룰·데이터 관리·trace 조회 등)는 `Authorization: Bearer <토큰>` 헤더를 요구합니다.

> ⚠️ **신뢰 네트워크 전제 도구입니다.** 토큰은 평문(HTTP)으로 전송됩니다. 운영망/방화벽 격리 환경에서만 쓰고, 공용망에 노출할 때는 리버스 프록시(nginx 등)로 TLS 를 종단하세요.

### 1. 토큰 만들기

```bash
# 충분히 긴 랜덤 토큰을 하나 생성 (예시)
openssl rand -hex 32
#  → 7f3a9c2e8b1d4f6a0c5e9b2d7a4f1c8e3b6d9a2f5c8e1b4d7a0c3e6b9d2f5a8c
```

### 2. server 기동 시 토큰 설정

```bash
# 방법 A — 환경변수 (운영 권장)
export APILENS_AUTH_API_KEY="여기에-생성한-토큰"
java -jar apilens-server-<version>.jar

# 방법 B — 한 줄로 (inline 환경변수)
APILENS_AUTH_API_KEY="여기에-생성한-토큰" java -jar apilens-server-<version>.jar

# 방법 C — 시스템 프로퍼티 (env 보다 우선)
java -Dapilens.auth.api-key="여기에-생성한-토큰" -jar apilens-server-<version>.jar
# ⚠️ -D 로 준 키는 같은 서버의 다른 사용자도 ps 로 볼 수 있습니다 — 여럿이 쓰는 서버에서는 방법 A(환경변수)를 쓰세요 / keys passed with -D are visible to other users via ps

# 방법 D — Docker
docker run -e APILENS_AUTH_API_KEY="여기에-생성한-토큰" -p 8765:8765 <image>

# 토큰을 설정하지 않으면? → 무인증으로 기동 (v0.2 동일) + 기동 시 경고 로그 1회
```

### 3. 브라우저(UI)에서 사용

토큰을 켠 server 에 브라우저로 접속하면 조회가 401 로 막히고 토큰 입력을 안내합니다. 설정 페이지(`/settings`)에서 토큰을 입력하면 브라우저 세션(`sessionStorage`)에 저장되고, 이후 모든 요청에 자동으로 헤더가 붙습니다. (브라우저 탭을 닫으면 토큰도 지워집니다 — 재접속 시 다시 입력.)

### 4. API 직접 호출 (curl · 스크립트)

```bash
# 토큰 없이 → 401
curl http://localhost:8765/v1/traces
#  → {"error":"unauthorized"}

# 토큰 헤더로 → 200
curl -H "Authorization: Bearer 여기에-생성한-토큰" http://localhost:8765/v1/traces

# 스크립트에서는 환경변수로 깔끔하게
export APILENS_TOKEN="여기에-생성한-토큰"
curl -H "Authorization: Bearer $APILENS_TOKEN" http://localhost:8765/v1/traces
```

### 면제 경로 (토큰 없이도 동작)

토큰을 켜도 아래 경로는 인증에서 **제외**됩니다:

- **agent 적재** (`POST /v1/spans`) — agent 모듈을 바꾸지 않기 위한 선택입니다. **토큰을 켜도 NAS·원격 agent 의 trace 적재는 끊기지 않습니다.**
- **Setup wizard** (`/v1/setup/**`) · **헬스체크** (`/actuator/health`) · **정적 화면·자산** (`/`, `/index.html`, `/assets/**`)

### 키 교체

토큰은 DB 에 저장하지 않고 server 기동 옵션으로만 둡니다. 키를 바꾸려면 **새 토큰으로 server 를 재시작**하세요.

> Authentication is **opt-in**. Set `APILENS_AUTH_API_KEY` (env) or `-Dapilens.auth.api-key` (system property) to require a `Authorization: Bearer <token>` header on management/query APIs. The agent ingest endpoint (`POST /v1/spans`), setup wizard, health check, and static assets are exempt. Without a token the server runs unauthenticated (same as v0.2) with a one-time warning. Token travels over plain HTTP — keep it on a trusted network or terminate TLS with a reverse proxy. A key passed with `-D` is visible to other users on the same host via `ps`; prefer the environment variable on shared hosts.

---

## 유지보수 모드 (수신 일시정지) | Maintenance Mode (v0.3.1+)

디스크 최적화(VACUUM)·정리는 SQLite write 잠금을 점유합니다. 적재(ingest)가 계속 들어오는 동안 정리하면 잠금 경합(`SQLITE_BUSY`)으로 부분 실패할 수 있습니다. **유지보수 모드**는 운영 중인 서비스를 멈추지 않고 **collector 의 적재만 잠시 끊어** 정리를 잠금 경합 없이 끝내게 해줍니다.

- 설정 페이지(`/settings`)의 "데이터 관리" 섹션에서 **[수신 일시정지]** 버튼을 누르면 수신이 멈춥니다. 정리(최적화·삭제)가 끝나면 **[수신 재개]** 버튼으로 다시 켜세요.
- 일시정지 중에는 화면 상단에 배너("수신 일시정지 중 — 이 동안 들어온 데이터는 저장되지 않습니다")가 뜨고, 대시보드 실시간 갱신이 멈춥니다.
- 일시정지 중 들어오는 trace 는 server 가 **503 으로 거부**하며 **저장되지 않습니다**. agent 는 해당 batch 를 drop 합니다.
- **켜둔 채 잊어도 30분 뒤 자동으로 재개**됩니다 (안전장치). 유지보수는 수 분 내 짧게 끝내고 즉시 재개하는 것을 전제로 합니다.
- 상태는 메모리에만 두므로 **server 를 재시작하면 항상 수신 중(false)으로 복귀**합니다 (DB 에 저장하지 않음).
- ⚠️ **[전체 삭제]는 수신을 멈춘 상태에서 누르고, 밤 정리 시간(기본 04:00)은 피하세요** (v0.7.1+). 밤 정리가 안 쓰는 SQL 원문을 되찾는 몇 초와 [전체 삭제]가 겹치면, 그사이 새로 들어온 흐름 수십 건의 SQL 원문이 상세 화면에서 잠시 안 보일 수 있습니다. **기록 자체는 하나도 잃지 않습니다** — 같은 SQL 이 다시 들어오면 저절로 복구됩니다. v0.8+ 는 밤 정리가 겹침을 알아채면 그 회차를 멈추고 다음 밤에 다시 합니다 — 다 막지는 못하므로 이 운영 규칙은 그대로 지켜 주세요.

> **Maintenance mode** lets you pause ingest (without stopping your monitored services) so disk optimization (VACUUM) and cleanup run without write-lock contention. Toggle it from the "데이터 관리" section on `/settings`. While paused, `POST /v1/spans` returns `503 Retry-After: 60` and incoming traces are **not stored**. A 30-minute max-pause cap auto-resumes ingest if you forget. The state is in-memory only — a server restart always resumes ingest. ⚠️ **Pause ingest before pressing [전체 삭제] (purge), and avoid the nightly cleanup window (04:00 by default)** — if a purge overlaps the few seconds in which the nightly sweep reclaims unreferenced SQL statements, the SQL text of a few dozen traces that arrive in that window may be missing from the detail view for a while. Nothing is lost, and the text comes back the next time the same statement is ingested. From v0.8, the nightly sweep stops that night's round when it notices such an overlap and retries the next night — it cannot catch every overlap, so keep the rule above.

---

## 현재 한계 | Current Limitations

투명하게 적어둡니다. 운영 도입 결정 시 참고하세요. **이 절은 지금 버전의 상태입니다** — 버전별로 무엇이 언제 해소됐는지는 [CHANGELOG](./CHANGELOG.md) 를 보세요.

- **단일 서비스 추적** — 서비스 간 분산 trace 연결(MSA)은 향후 예정 (아래 로드맵)
- **비동기 경계에서 흐름이 끊깁니다** — `@Async` 처럼 다른 스레드로 넘어간 작업은 부모 흐름과 이어지지 않고 따로(단독 흐름) 기록됩니다. 그 안의 외부 호출도 같습니다(진입점 옵션 `require-entry-root` 를 켜면 기록하지 않습니다). WebFlux(reactor) 비동기 경로는 아직 추적하지 않습니다
- **외부 호출은 Spring 내장 요청 구현만 기록합니다** — `AbstractClientHttpRequest` 를 상속한 Spring 내장 구현(RestClient · RestTemplate 이 쓰는 것)만 잡습니다. JDK 내장 `HttpURLConnection` · `java.net.http.HttpClient` 를 직접 부르는 코드 · WebClient(reactor) · OpenFeign 등 자체 HTTP 클라이언트 · 이 클래스를 따르지 않고 직접 만든 `ClientHttpRequest` 구현은 기록하지 않습니다
- **외부 호출의 시간 · 상태는 응답 머리(상태 코드)까지입니다. 본문 전송 지연과 본문 단계의 실패는 아직 반영되지 않습니다**
- **외부 호출 기록은 우리 앱 쪽 기록입니다** — 상대 서비스의 흐름과 잇지 않습니다(흐름을 잇는 요청 머리를 읽지도 보내지도 않습니다). 요청 · 응답 본문은 저장하지 않습니다 — 상세 화면의 본문 칸은 「(no request body)」로 보입니다. 경로는 그대로 보입니다 — 경로에 넣은 값(경로 매개변수 포함)은 마스킹을 거치지 않습니다. 응답을 읽지도 닫지도 않고 버리는 코드에서는 agent 가 응답 머리를 기다리느라 그만큼 늦어질 수 있습니다(응답을 닫는 코드는 닫을 때 이미 머리를 기다리므로 새 대기가 없습니다). 응답 머리를 기다리다 시간이 초과되면 앱 로그의 예외 원인(`Caused by`)과 상세 화면의 오류 스택에 agent 프레임(`io.apilens.agent…`)이 함께 찍힐 수 있습니다 — 원인은 상대 서버이고, agent 는 응답 머리를 먼저 읽은 자리일 뿐입니다. 드물게, 응답 머리를 기다리다 실패한 예외가 실행 시간 예외였으면 앱이 받는 예외가 `java.lang.RuntimeException`(원인 = 원래 예외)으로 감싸질 수 있습니다.
- **외부 호출 기록을 끄려면** `-Dapilens.instrument.exclude-packages=org.springframework.http.client.` 를 적으세요 — 이 접두는 그 패키지의 계측 전부를 끕니다([Agent 옵션](./docs/agent-options.md))
- **주소가 없는 요청은 이름으로 보입니다** — 주소는 컨트롤러 메서드에 적힌 경로 틀(`/api/orders/{id}`)로 만듭니다. 경로 틀을 얻지 못한 요청, 0.13.0 으로 올리기 전에 쌓인 기록, 옛 agent 가 보낸 기록에는 주소가 없고 이름으로 찾습니다. 새 agent 를 깔고 앱을 다시 띄운 뒤 들어온 요청부터 주소가 남습니다. 함수형 라우터(`RouterFunction`)로 받은 요청은 들어온 요청으로 기록되지 않고, 그 안의 서비스 · DB 호출만 따로 보입니다
- **값이 든 주소로는 찾지 못합니다** — `/api/orders/{id}` 처럼 값 자리를 뺀 꼴로 찾으세요. `/api/orders/42` 로는 나오지 않습니다. 수집기는 주소의 모양만 보고, 그것이 경로 틀인지 값이 든 실제 경로인지는 가르지 못합니다 — 경로를 적지 않은 매핑이나 다른 프로그램이 보낸 기록에서는 값이 든 경로가 주소로 보일 수 있습니다
- **Trace 상세의 실제 경로는 가려지지 않습니다** — 들어온 요청의 실제 경로(`/api/orders/42`)는 마스킹을 거치지 않고 저장되고 보입니다(주소를 적을 때 쿼리 문자열과 요청 헤더는 읽지 않습니다. 다만 메서드가 인자로 받은 값은 본문에 남습니다 — 바로 아래 항목). 경로에 개인 값이 드는 주소가 있으면 그 컨트롤러를 계측에서 빼세요 — 요청 줄과 실제 경로가 안 남습니다. 다만 안쪽 서비스 · DB 호출은 따로 기록되고 서비스 메서드의 인자에 같은 값이 들 수 있습니다. 그것까지 안 남기려면 「진입점 없는 흐름 만들지 않기」 옵션(`apilens.instrument.require-entry-root` · 기본 꺼짐)을 함께 켜세요 — 그러면 배치 · 예약 작업의 기록도 안 남습니다([Agent 옵션](./docs/agent-options.md))
- **메서드가 인자로 받은 헤더 · 쿠키 · 매개변수는 본문에 남습니다** — `@RequestParam` · `@RequestHeader` · `@CookieValue` · `HttpHeaders` · `HttpEntity` 로 받은 값입니다. 기본 마스킹 룰은 쿠키, `X-Auth-Token` 처럼 룰에 없는 이름의 헤더, `String` 하나로 받은 토큰 · 비밀번호를 가리지 못합니다. 헤더 이름과 `Bearer …` 꼴은 마스킹 룰을 더해 가리고, `@CookieValue` 로 받은 쿠키와 `String` 비밀번호는 그 컨트롤러를 계측에서 빼세요. 실제 경로와 마찬가지로 컨트롤러만 빼면 값을 넘겨받은 서비스 · DB 호출의 본문에는 남습니다 — 그것까지 안 남기려면 `apilens.instrument.require-entry-root=true` 를 함께 켜세요(배치 · 예약 작업의 기록도 안 남습니다)
- **「들어온 요청만」은 컨트롤러 메서드가 맨 위인 기록을 남깁니다** — 요청 밖에서 불린 컨트롤러 메서드도 들어가고, 계측에서 뺀 컨트롤러의 요청과 0.13.0 으로 올리기 전에 쌓인 기록은 빠집니다
- **메서드가 인자로 받지 않은 요청 헤더와, 응답을 직접 쓰는 컨트롤러의 응답 본문은 보이지 않습니다** — 응답 본문은 메서드가 돌려준 값을 기록한 것이라 `HttpServletResponse` 에 바로 쓴 내용은 남지 않습니다. 파일 · 업로드 · 스트림 · 메일 첨부 · 커넥션 풀 · 엑셀 문서 · CSV 파서 · 폴더 목록 · `Blob` · 반복자 같은 객체는 읽지 않고 그 자리에 `[skipped:타입]` 글자만 남깁니다
- **`javax.servlet` 을 쓰는 앱과 옛 Spring 판은 실제 앱으로 확인하지 못했습니다** — 주소가 안 남을 수 있고(이름으로 보이고 이름으로 찾습니다), agent 가 요청 객체를 기록하다 응답에 세션 쿠키를 붙이지 않게 한 고침이 통하는지도 확인 전입니다
- **메서드 인자는 이름 대신 `arg0` · `arg1` … 로 보입니다** — 앱을 `-parameters` 로 빌드해도 같습니다. 그래서 `String password` 처럼 하나로 받은 값에는 키 이름 룰이 걸리지 않습니다
- **JDBC 파라미터 키 이름 마스킹 한계** — 위 [PII 마스킹](#pii-마스킹--pii-masking) 경고 참조
- **인증은 선택적, TLS 미내장** — API Key 인증을 켤 수 있습니다 (위 [인증](#인증--authentication-v03) 섹션). 다만 토큰은 평문(HTTP)으로 전송되고 agent 적재 경로(`/v1/spans`)는 무인증 면제이므로 **여전히 신뢰 네트워크 전제**입니다. 공용망 직접 노출 금지 — TLS 가 필요하면 리버스 프록시로 종단하세요. API 문서(`/swagger-ui`·`/v3/api-docs`)도 토큰 없이 열립니다
- **weaving 계측 제외로 뺄 수 없는 계층이 있습니다** — MyBatis mapper 는 화면에 보이는 이름과 계측이 걸리는 이름이 달라, 화면 이름을 계측 제외 JVM 옵션에 적어도 제외되지 않습니다(경고도 뜨지 않습니다). 대신 **원격 계측 설정으로는 화면 이름 그대로 개별 제외할 수 있습니다(재시작 불요)** — 자세한 내용과 두 방식의 차이는 [Agent 옵션](./docs/agent-options.md) 참조
- **원격 계측 설정은 줄이는 방향만, 영구 아님** — 원격 지시는 JVM 시작 옵션 값을 기준으로 줄이는 쪽(및 시작값 복귀)만 적용되고, 원격 값은 메모리에만 있어 재시작하면 시작 옵션 값으로 돌아갑니다. 특히 **개별 제외 목록을 원격으로 전부 비우는 지시는 전달되지 않습니다** — 빈 목록 저장은 "지시 없음"이 되어(철회와 같음) agent 에 이미 적용된 제외 목록은 그대로 남습니다. 걸린 제외를 풀려면 남길 항목만으로 저장하거나 JVM 을 재시작하세요(화면에도 같은 안내가 항상 표시됩니다)
- **흐름의 위쪽을 빼면 아래가 조각납니다** — 계측 제외는 "그 클래스의 기록을 만들지 않는다"는 뜻이지 "그 아래 호출을 따라가지 않는다"는 뜻이 아닙니다. 조상을 빼면 그 아래 호출들이 각자 독립된 시작점이 되어 조각난 흐름이 쏟아질 수 있습니다. "진입점 없는 흐름 만들지 않기" 옵션(기본 꺼짐)으로 **완화**할 수 있지만 소멸은 아닙니다 — 옵션을 켜지 않으면 그대로이고, 켜면 **진입점 밖에서 시작되는 흐름이 통째로 안 남는** 대가가 있습니다(배치 워커가 대표적인 예이고, 메시지 소비자·기동 작업·요청에서 갈라진 별도 스레드도 포함됩니다). **빼기 전에 [계측 분석](#주요-기능--features) 화면에서 예상 결과를 먼저 확인하세요**
- **대용량 단일 trace 의 적재 잠금 경합** — 한 trace 가 수만 개의 span 을 만드는 과잉 계측 환경에서는 대량 INSERT 가 SQLite write 잠금을 오래 점유해, 동시에 들어오는 다른 trace 가 일시적으로 거부(`SQLITE_BUSY`)될 수 있습니다. 지금은 세 가지로 대응합니다 — 적재를 청크로 나눠 커밋 · 계측량 제어 옵션으로 근본 축소 · 계측 분석 화면으로 무엇을 줄일지 판단. 다만 계측량이 과도하면 여전히 발생할 수 있습니다
- **돌려받은 디스크 공간은 영구적이지 않습니다** — 정리·최적화로 회수한 공간은 트래픽이 늘면 다시 그만큼 채워집니다. 파일 크기를 계속 낮게 유지하려면 보관 기간을 줄이거나 계측량 자체를 줄이는 편이 근본적입니다. 오래 밀려 있던 빈 공간을 한 번에 돌려받는 절차는 [API 문서](./docs/api.md) 의 「밀린 빈 공간을 한 번에 돌려받기」 절에 있습니다
- **고아 기록이 생기는 것 자체를 막지는 못합니다** — 흐름 요약을 저장하지 못하면 그 흐름의 기록만 남아 어디에도 안 붙는 「고아 기록」이 됩니다. 가장 큰 원인이던 저장 경합은 없앴지만 다른 이유(디스크 부족·비정상 종료 등)는 남아 있고, 그렇게 생긴 고아는 **자동 정리가 이틀에 걸쳐 치우는 방식**입니다 — 즉시 사라지지 않습니다. 설정 페이지의 「요약 저장 실패」 누계가 0 이 아니면 그 밤에 그런 흐름이 있었다는 뜻입니다
- **같은 본문을 한 번만 저장하는 것의 효과는 「응답 내용이 얼마나 자주 바뀌는가」에 달려 있습니다** — v0.7+ 는 같은 요청·응답 본문을 저장소 전체에서 한 번만 담습니다. 같은 내용이 반복해서 들어오는 환경(폴링 응답 등)일수록 많이 줄고, **매번 다른 내용이 들어오는 환경에서는 거의 안 줄어듭니다.** 줄어드는 비율을 미리 약속할 수 없어 각자의 환경에서 재 보셔야 합니다. 그리고 줄어드는 것은 **새로 들어가는 양**이라 파일 크기가 그날 바로 줄지는 않습니다 — 이미 쓴 페이지는 아래 항목대로 밤 정리와 빈 공간 회수가 평소 속도로 돌려줍니다
- **SQL 원문 표는 어느 흐름도 더 안 가리키는 원문만 되찾습니다** — v0.7+ 는 span 속성 안의 SQL 원문을 별도 표에 한 번만 담습니다. v0.7.1+ 는 그 표에서 **아무 기록도 더 가리키지 않게 된 원문**을 밤 정리와 [전체 삭제]에서 되찾습니다. 참조가 남아 있는 원문은 그대로 남으므로, 이 표는 **지금 보관 중인 기록이 쓰는 SQL 의 종류 수만큼** 남습니다(바이트가 아니라 종류 수입니다). 앱이 문자열을 이어 붙여 SQL 을 만들면(`IN (?,?,?)` 의 물음표 개수가 매번 다른 형태 등) 종류가 빠르게 늘 수 있습니다 — **배포할 때만 느는 것이 아닙니다.** 이 프로젝트 운영 환경에서는 배포가 없던 8일 동안 하루 약 50 종씩 늘어 **527 종**이 됐습니다(2026-09-14 23:28 · 운영 DB 를 읽기 전용으로 조회해 셌습니다). ★줄어든 양을 견줄 때는 **v0.7.1 첫 밤 이후 값끼리만** 비교하세요 — 그 이전 값과 직접 빼면 회수가 없던 기간이 섞입니다
- **대시보드 차트의 점은 전부가 아니라 대표 점입니다** — v0.9+ 차트는 고른 시간 범위 전체를 그리는 대신, 서버가 시간 칸마다 **가장 느린 정상 요청 하나와 오류**를 골라 보낸 점만 찍습니다. 오류가 아주 많은 창에서는 오류도 시간 칸마다 가장 느린 하나로 줄이고, 차트 아래 범례 줄에 「오류 X건 중 Y점만」으로 알립니다(시간 칸마다 오류 건수는 늘 함께 옵니다). 범례 줄에는 창 전체 건수와 그린 점 수가 늘 나옵니다. **24시간·7일처럼 긴 창은 점이 거의 다 slow(노란) 색인 것이 정상입니다** — 시간 칸이 길어 칸마다 가장 느린 요청을 고르기 때문입니다. **보관 기간보다 긴 창은 보관 기간 밖 구간이 비어 있는 것이 정상입니다**(예: 보관 1일 설치의 7일 창은 왼쪽 6일이 빕니다 — 그 시간에 수신이 있었어도 이미 지워졌습니다). 차트 아래 목록은 그 창의 **최근 10건**부터 보이고 [더 보기] 로 **최근 100건**까지 펼칩니다 — 차트에 점으로 안 찍힌 요청은 목록에서 찾고, 100건보다 앞의 요청은 검색어나 시간 범위로 좁혀 찾으세요
- **바깥 시스템이 멈춰 외부 호출 오류가 한꺼번에 쌓이면 차트에서 들어온 요청의 오류가 덜 보일 수 있습니다** — 오류가 아주 많은 창에서 차트는 시간 칸마다 가장 느린 오류 하나만 그리는데, 시간 초과로 끝난 외부 호출이 대개 그 자리를 차지합니다. 이때 「들어온 요청만」을 켜면 요청 밖에서 부른 외부 호출이 빠지고 들어온 요청만으로 차트를 다시 그립니다
- **차트 점 조회는 서버 전체에서 한 번에 하나만 돕니다** — 큰 창 조회가 수집기의 데이터 받기를 밀어내지 않게 하려는 것입니다. 그래서 24시간·7일 같은 긴 창을 여러 탭에서 함께 보면 범례 줄에 「서버가 바빠 …」가 자주 보일 수 있고, 그동안 차트는 직전 점을 그대로 보여 줍니다. Live 를 켠 24시간·7일 창의 차트 점은 **30초마다** 다시 받으므로 오른쪽 끝 시간 칸이 그만큼 늦게 채워집니다(아래 목록은 5초마다). 보관 기간을 30일처럼 길게 두어 데이터가 많은 설치에서는 7일 창 조회 한 번이 1초를 넘을 수 있고, 밤 정리(기본 04:00)와 겹치면 그 조회 시간만큼 데이터 받기가 늦어질 수 있습니다 — 수집기 로그에 `trace points slow:` 줄이 날마다 보이면 이 경우입니다
- **수집기가 멈춰 있는 동안에는 그 사실을 스스로 알릴 수 없습니다** — 수집이 한동안 끊겼다가 다시 들어오면 그 구간(직전에 마지막으로 받은 시각과 그 사이 공백)을 수집기 로그에 `ingest resumed:` 한 줄로 남깁니다. 다만 이것은 **나중에 되짚기 위한 기록이지 무슨 일이 나면 알려 주는 장치가 아닙니다.** 수집기 프로세스가 아예 없던 구간은 **다시 켜진 뒤에야** 드러납니다 — 그 표시를 만들어 주는 것이 바로 그 프로그램이기 때문입니다. 공백이 10분 미만이거나 처음 등록된 서비스면 줄이 안 남는 것도 정상입니다. **수집기가 계속 떠 있는지는 바깥에서 지켜보세요** (프로세스 관리자·헬스 체크 등)
- **JDK 27 에서 띄운 앱에서는 agent 가 요청 구간을 남기지 않을 수 있습니다** — JDK 27 에서 띄운 시험용 앱에서 agent 가 요청 구간을 남기지 않았습니다(0.11.0 도 같음 · 원인 확인 전). JDK 21 에서는 남습니다 — 22~26 은 이번에 확인하지 않았습니다
- **화면에 남은 알려진 한계** — 창 높이가 약 445px 보다 낮으면 Trace 상세 아래 패널이 창 밖으로 잘릴 수 있고(계산값), 창 폭 1280~1439px 에서는 대시보드 위 띠가 두 줄로 보입니다. Live 를 켠 채 「끊긴 요청」 칸 조회만 실패한 순간에 [차트 일시 정지] 를 누르면 정지 동안 실패 표시 대신 직전 목록이 보이고, Live 를 끈 채 시간 창을 넘길 때 차트 점 조회만 실패하면 요약 숫자와 「끊긴 요청」 칸 목록이 서로 다른 창의 값을 보일 수 있습니다
- **아주 깊이 중첩된 JSON 본문에서는 키 이름 룰이 걸리지 않습니다** — 중첩 깊이가 1000 을 넘는 JSON 본문은 마스킹 엔진이 JSON 으로 읽지 못해 값 패턴 룰(주민번호 · 카드번호)만 적용됩니다. 키 이름 룰(password · token 등)이 걸리지 않아 그 키의 값이 그대로 저장됩니다. 저장과 프리뷰가 같습니다. 대상 앱이 이런 본문을 거부하더라도 agent 는 요청 본문을 잡아 보냅니다
- **마스킹 프리뷰 한 번이 느린 룰에서는 약 2초까지 걸릴 수 있습니다** — 결과 글자를 만들 때와 가린 곳을 셀 때 시간 한도(1000ms · 코드 상수)를 따로 씁니다. 세는 쪽이 한도를 넘으면 수와 강조만 비고 결과 글자는 그대로 나옵니다
- **수집기를 x86-64(AVX-512) 서버에서 띄울 때는 고침판 JDK 를 쓰세요** — Java4Shell(CVE-2026-114938)이 고쳐지지 않은 JDK 에서는 요청의 `cursor` 값이 JDK Base64 디코더로 바로 들어갑니다. 고침판은 Oracle 공지에 적힌 판입니다. arm64 서버는 해당하지 않습니다 / On x86-64 (AVX-512) hosts, run the collector on a patched JDK (the fixed version in Oracle's advisory or later); arm64 hosts are not affected.

---

## 향후 예정 | Roadmap

순서와 범위는 바뀔 수 있습니다. 이미 나온 기능은 위 [주요 기능](#주요-기능--features) 표에 있고, 무엇이 언제 들어왔는지는 [CHANGELOG](./CHANGELOG.md) 를 보세요. Subject to change.

- **멀티 서비스 분산 추적 (MSA)** — `traceparent` 전파 기반 cross-service trace 연결. 단일 서비스 추적 한계 해소
- **화면 성능** — 점이 많은 범위에서도 차트가 부드럽게 흐르도록 개선 (v0.9+ 차트는 최근 500건에 묶이지 않고 고른 범위 전체를 대표 점으로 그립니다 — 흐름의 부드러움은 아직 재지 않았습니다)
- **인증 보강** — TLS 종단·ingest 토큰·세션 기반 인증
- **agent 보강 후보** — JDBC 파라미터 이름 기반 마스킹(컬럼 이름 추적), `@Async` 비동기 경로 ([CHANGELOG](./CHANGELOG.md) Unreleased 후보 참조)
- **저장량 계속 줄이기** — 옛 형태로 쌓인 행이 다 사라진 뒤 쓰지 않게 된 본문 열을 정리하고, 바인딩 개수만 다른 같은 SQL 을 한 벌로 접을지 검토합니다 (위 [현재 한계](#현재-한계--current-limitations) 참조)

---

## 문서 | Documentation

- **[API 계약](./docs/api.md)** — 5개 엔드포인트의 요청/응답 계약, 인증, 유지보수 모드(수신 일시정지) API, 마스킹 동작. | REST API reference.
- **[Agent 옵션](./docs/agent-options.md)** — agent 부착 시 JVM 시스템 프로퍼티 명세. | Agent JVM system properties.
- **[설치·설정 가이드](./docs/setup.md)** — 설치 마법사·서비스 등록·인증·헬스 체크. | Setup guide.
- **[Span attribute 키](./docs/otel-attributes.md)** — OpenTelemetry semantic conventions 기반 span 속성 키. | Span attribute keys.
- **[보안 공지 대조표](./docs/security.md)** — 이 버전이 쓰는 부품의 공지된 취약점 · 고침판 · 이 제품에서의 성립 여부. | Security advisories check.
- **[변경 이력](./CHANGELOG.md)** — 버전별 변경 사항. | Changelog.

> 필드 단위 API 계약은 server 를 띄운 뒤 `/swagger-ui` (자동 생성 스펙)가 단일 진실 출처입니다. | The generated OpenAPI spec at `/swagger-ui` is the source of truth for the API contract.

---

## 라이선스 | License

[Apache License 2.0](./LICENSE). 무료 오픈소스입니다 (donation only).
Free and open source under the Apache 2.0 License.

화면 글꼴 IBM Plex Sans KR · IBM Plex Mono 는 SIL Open Font License 1.1 입니다 — 고지: [`apilens-ui/public/licenses/`](./apilens-ui/public/licenses/) (jar 안 `static/licenses/`). | The bundled IBM Plex fonts are under the SIL Open Font License 1.1.

---

## 기여 | Contributing

버그 리포트·기능 제안·PR 모두 환영합니다.
특히 다양한 운영 환경(WAS·DB·프레임워크 조합)에서의 부착 경험 리포트가 큰 도움이 됩니다.

Bug reports, feature requests, and PRs are all welcome — attachment reports from diverse
production environments (WAS / DB / framework combinations) are especially valuable.

---

## 개발자 | Developer

1인 개발자로, 개발자와 운영자를 위한 작고 유용한 도구들을 만들고 있습니다.
Solo developer building small, useful tools for developers and operators.

- 이전 프로젝트 | Previous project: **LogLens** — Spring Boot 로그 분석 데스크탑 앱
