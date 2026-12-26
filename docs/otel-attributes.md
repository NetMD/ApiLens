# OpenTelemetry Attribute 키 명세

Agent가 채우고 server가 그대로 저장 → UI가 표시할 때 참조하는 `span.attributes`
키 목록. **OpenTelemetry semantic conventions와 호환되는 키만 사용**한다 — 자체
포맷을 만들지 말 것 (나중에 Jaeger export 가능하게 하려는 목표).

저장은 그냥 JSON object. server는 키를 검증하지 않는다 (forward-compat). 단,
agent가 이 명세를 따라야 UI 측 표시 로직이 깔끔해진다.

---

## HTTP (SERVER / CLIENT span)

| 키                   | 타입   | 예시                  | 설명                                 |
| -------------------- | ------ | --------------------- | ------------------------------------ |
| `http.method`        | string | `"POST"`              | 메서드 — SERVER 는 흐름의 맨 위 구간에만 |
| `http.url`           | string | `"/api/orders/42"`    | (SERVER) 값이 든 실제 경로만 — 스킴 · 호스트 · 쿼리 문자열 없음 · (CLIENT) 스킴 · 호스트 · 포트 · 경로 |
| `server.address`     | string | `"192.0.2.39"`        | (CLIENT) 부른 상대 호스트 — IPv6 는 괄호 없이 |
| `server.port`        | int    | `1234`, `443`         | (CLIENT) 부른 상대 포트 — URL 에 없으면 스킴 기본값(http 80 · https 443) · 그 밖 스킴은 키 없음 · `http.url` 에는 기본 포트를 채우지 않음 |
| `http.route`         | string | `"/api/orders/{id}"`  | (SERVER) 경로 틀 — 값 자리를 `{id}` 처럼 비운 꼴 · 앱 경로 머리(context path) 포함 |
| `http.status_code`   | int    | `200`, `500`          | 응답 상태                            |

**SERVER span 의 `http.method` · `http.url` · `http.route` 는 v0.13.0 부터 agent 가 흐름의 맨 위 구간에만 채웁니다.** `http.url` 은 실제 경로만 담습니다 — 쿼리 문자열과 `;` 뒤 경로 매개변수는 빼고, 요청 헤더는 읽지 않습니다. 현재 마스킹은 payload 본문에만 걸리므로 **경로에 넣은 값은 가려지지 않은 채 저장되고 보입니다.** 값마다 2,048자를 넘으면 잘립니다. 경로 틀을 얻지 못한 요청에는 `http.route` 가 없고 메서드와 실제 경로만 남습니다.

**화면과 검색이 쓰는 주소는 맨 위 SERVER 구간의 `http.method` 와 `http.route` 를 빈칸 하나로 이은 글자입니다**(`POST /api/orders/{id}`). 수집기가 받을 때 만들고, `http.url` 로 대신 채우지 않습니다. 메서드는 대문자 영문 16자까지, 경로 틀은 `/` 로 시작하는 512자까지이고 `?` · `#` · 제어 문자 · 줄 끝 문자가 없어야 합니다. 하나라도 어긋나면 주소를 비우고 그 요청은 이름으로 보입니다(구간 속성은 받은 그대로 저장합니다). 수집기는 모양만 봅니다 — 다른 프로그램이 `http.route` 에 값이 든 경로를 넣어 보내면 그 글자가 그대로 주소가 됩니다.

**CLIENT span 의 `http.url` 은 스킴 · 호스트 · 포트 · 경로만 담습니다**(ApiLens agent 가 보낸 기록 기준 — 서버는 속성을 검사 · 마스킹하지 않습니다) — 쿼리 · 프래그먼트 · 사용자 정보는 agent 가 보내기 전에 뺍니다. 경로(`;` 뒤 경로 매개변수 포함)는 마스킹을 거치지 않으므로 경로에 넣은 값은 그대로 보입니다.

HTTP 메서드 · URL · 상태 코드는 SERVER 와 같은 이름(`http.*`)을 그대로 쓰고, 상대 주소만 현행 이름(`server.address` · `server.port`)을 씁니다 — 오류 판정 키(`http.status_code`)를 바꾸지 않기 위해서입니다.

---

## DB (DB span)

| 키                    | 타입   | 예시                            | 설명                          |
| --------------------- | ------ | ------------------------------- | ----------------------------- |
| `db.statement`        | string | `"SELECT * FROM orders WHERE..."` | SQL (parameter는 `?`로)        |
| `db.parameters`       | array  | `["42", "alice"]`               | bound parameter 배열          |
| `db.rows_affected`    | int    | `1`, `0`                        | UPDATE/DELETE/INSERT의 영향 row |
| `db.connection`       | string | `"jdbc:postgresql://..."`       | 마스킹 권장 (호스트/계정 노출) |

`db.parameters`는 마스킹 엔진이 적용 — 주민번호/카드번호가 들어오면 알아서 가림(현재 attributes 는 마스킹을 거치지 않습니다 — 위 HTTP 절 참조).

---

## Exception (status=ERROR span)

| 키                    | 타입   | 예시                             | 설명                              |
| --------------------- | ------ | -------------------------------- | --------------------------------- |
| `exception.type`      | string | `"NullPointerException"`         | 예외 클래스 simple name          |
| `exception.message`   | string | `"Cannot invoke ... on null"`    | 예외 메시지                       |
| `exception.stacktrace`| string | `"java.lang...\n  at ...\n..."` | 멀티라인 stacktrace (원인 사슬 `Caused by:` 포함). agent 가 **4,096자 후미 절단** — 초과분은 잘리고 끝에 `... (truncated)` 가 붙음 |

UI는 status=ERROR span 옆에 stacktrace 박스를 빨갛게 표시 (CLAUDE.md 디자인 결정).

---

## Code location (모든 span 공통, optional)

| 키                | 타입   | 예시                              | 설명                                  |
| ----------------- | ------ | --------------------------------- | ------------------------------------- |
| `code.namespace`  | string | `"com.example.OrderService"`     | 클래스 풀네임                         |
| `code.function`   | string | `"createOrder"`                   | 메서드명                              |

운영자가 코드 어느 지점인지 식별할 때 필요. agent가 ByteBuddy advice로 자동 채움.

---

## SpanKind (span 종류)

각 span 은 다음 5종 중 하나의 `spanKind` 를 가진다 (OpenTelemetry 호환 + UI 전용 1종).

| SpanKind   | 용도                                                              |
| ---------- | ----------------------------------------------------------------- |
| `SERVER`   | 들어오는 요청을 받는 쪽 (HTTP controller 진입 등)                 |
| `CLIENT`   | 외부로 나가는 호출 (HTTP client, 외부 API 호출 등) — v0.11.0 부터 Spring RestClient · RestTemplate 외부 호출(응답 머리까지) |
| `INTERNAL` | 같은 프로세스 안의 내부 작업 (`@Service` 메서드, agent.startup 등)|
| `DB`       | DB 호출 (JDBC PreparedStatement 등). DB 속성 표가 적용되는 span   |
| `UI_EVENT` | 브라우저 측 이벤트 (JS tracer — 향후 사용)                        |

- **`INTERNAL`** span 은 위 HTTP / DB / Exception 표의 키를 그대로 쓸 수 있고, 추가로
  `code.namespace` / `code.function` (Code location 표)로 코드 위치를 식별한다. agent
  startup hello span(`operationName=agent.startup`)도 `INTERNAL` 이다.
- **`UI_EVENT`** 는 브라우저에서 발생하는 이벤트를 위한 종류로, 현재 server/agent 는 채우지
  않는다 (JS tracer 도입 시 사용 예정). enum 값만 미리 정의되어 있다.

---

## v0.2+ 확장 후보 (지금은 사용 안 함)

- `messaging.system`, `messaging.destination` (Kafka, RabbitMQ — v0.2)
- `rpc.service`, `rpc.method` (gRPC — v0.3)
- `feature.flag.key`, `feature.flag.value` (조건부 동작 추적 — v0.3+)

---

## Agent 작업 시 주의

1. 위에 없는 키를 추가해도 server는 받아준다. 다만 UI에서 자동으로 예쁘게
   표시되지 않는다 (raw key/value 표).
2. 키 이름은 **점(`.`) 구분 OpenTelemetry 컨벤션** 따를 것. `httpMethod`나
   `db_statement` 같은 자체 표기 금지.
3. payload(body)와 attributes는 별도 흐름. body는 `payloads` 테이블, attributes는
   `spans.attributes_json`. 큰 데이터는 attributes에 넣지 말고 payload로 보내라.
4. 값에 PII가 들어갈 가능성이 있는 attribute(`db.parameters`, `http.url` 등)는
   마스킹 엔진의 정규식 룰이 적용되도록 텍스트 직렬화 시 일관된 형태 유지(현재 attributes 는 마스킹을 거치지 않습니다 — 위 HTTP 절 참조).
