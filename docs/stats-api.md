# 사용 통계 API — 서버가 받을 형식

앱이 동의한 사용자의 사용 통계를 서버로 보내는 형식이다. 무엇을 왜 모으는지는 [결정 기록 0016](decisions/0016-usage-stats.md)에 있다. 이 문서는 서버(nemo-api)가 받는 곳을 만들 때 보는 명세다. 앱은 이 받는 곳이 생기고 설정을 켜기 전까지 아무것도 보내지 않는다.

## 요청

`POST /api/stats/events` — 로그인 없이 부른다. 로그인 정보(토큰)를 보내지도, 요구하지도 않는다.

```json
{
    "installId": "3f2b6c1e-8a64-4d0e-9b7a-2c5d1e0f4a11",
    "appVersion": "0.3.1",
    "sentAt": 1765180800000,
    "events": [
        { "name": "app_open", "at": 1765180790000, "props": { "display": "twa", "version": "0.3.1" } },
        { "name": "listing_set", "at": 1765180795000, "props": { "kind": "sell", "priced": true } }
    ]
}
```

| 칸 | 모양 | 뜻 |
|---|---|---|
| `installId` | UUID 문자열 | 동의할 때 앱이 만든 무작위 번호. 계정과 연결하지 않는다 |
| `appVersion` | 문자열, 최대 12자 | 앱 버전 |
| `sentAt` | 정수(ms) | 보낸 때. 서버는 받은 때를 따로 적는다 |
| `events` | 배열, 1~50개 | 항목 |
| `events[].name` | 허용 목록의 이름 | 아래 표 |
| `events[].at` | 정수(ms) | 일어난 때(기기 시계라 어긋날 수 있다) |
| `events[].props` | 객체 | 아래 표의 칸만. 없으면 `{}` |

## 허용 목록

| `name` | `props` | 값 |
|---|---|---|
| `app_open` | `display`, `version` | `display`는 `twa`·`standalone`·`browser`, `version`은 최대 12자 |
| `snapshot` | `products`, `listed` | 둘 다 `0`·`1-4`·`5-19`·`20-99`·`100+` 중 하나 |
| `product_saved` | `source`, `photo`, `series` | `source`는 `add`·`quick`·`edit`, 나머지는 참·거짓 |
| `listing_set` | `kind`, `priced` | `kind`는 `sell`·`swap`, `priced`는 참·거짓 |
| `listing_cleared` | 없음 | |
| `card_opened` | `kind` | `sell`·`swap` |
| `card_shared` | `outcome` | `shared`·`downloaded`·`cancelled` |
| `list_filter` | `filter` | `listed` |

## 서버가 할 일

- **허용 목록에 없는 `name`은 그 항목만 건너뛰고** 나머지는 저장한다. `props`에 목록에 없는 칸이 있으면 그 칸만 버린다. 값이 선택지가 아니면 그 항목을 건너뛴다. 앱도 같은 규칙으로 먼저 거르므로, 건너뛴 것이 있으면 앱이 목록과 어긋난 것이다.
- 요청 본문은 8KB, 항목은 50개까지. 넘으면 `400`.
- `installId`가 UUID 모양이 아니면 `400`.
- **IP 주소와 User-Agent를 저장하지 않는다.** 요청 본문과 `installId`를 로그에 남기지 않는다(R4).
- 같은 항목이 두 번 올 수 있다(보낸 뒤 응답을 못 받은 경우). 지금은 중복을 허용하고, 집계할 때 `installId`·`name`·`at`으로 거른다.
- 같은 `installId`와 같은 IP에서 분당 60번을 넘으면 `429`.
- CORS: 앱의 주소(운영, Vercel 미리보기)에서 오는 요청을 허용한다.
- 보관: 180일이 지난 것은 지운다(제안, 결정 기록 0016에서 정하지 않았다).

## 응답

다른 API와 같은 봉투를 쓴다. 저장한 개수(`accepted`)를 돌려준다.

```json
{ "success": true, "message": "저장되었습니다.", "code": 200, "data": { "accepted": 2 } }
```

앱은 2xx이면 보낸 항목을 지운다. 그 밖의 응답이면 다시 보낸다(`400`은 같은 내용이 계속 실패하므로 버린다).

## 저장하는 표(제안)

```sql
CREATE TABLE usage_event (
    event_idx  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    install_id UUID        NOT NULL,
    name       VARCHAR(30) NOT NULL,
    props      JSONB       NOT NULL DEFAULT '{}',
    event_at   TIMESTAMP   NOT NULL,   -- 앱이 적은 때
    recv_at    TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX usage_event_name_recv ON usage_event (name, recv_at);
```

## 0단계를 볼 때의 집계(예)

```sql
-- 최근 7일 동안 내놓기를 정한 설치 수
SELECT count(DISTINCT install_id) FROM usage_event
WHERE name = 'listing_set' AND recv_at > now() - interval '7 days';

-- 최근 7일에 앱을 연 설치 수 대비, 판매 카드를 공유한 설치 수
SELECT
  count(DISTINCT install_id) FILTER (WHERE name = 'app_open')    AS opened,
  count(DISTINCT install_id) FILTER (WHERE name = 'card_shared'
                                       AND props->>'outcome' IN ('shared', 'downloaded')) AS shared
FROM usage_event WHERE recv_at > now() - interval '7 days';
```
