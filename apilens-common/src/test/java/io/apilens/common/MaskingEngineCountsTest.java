/*
 * Copyright 2026 ApiLens Contributors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package io.apilens.common;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.function.LongSupplier;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * [Phase R35] {@link MaskingEngine#maskWithCounts(String, String)} — per-rule counts, changed-value pointers and
 * "same text as {@code mask}".
 *
 * <p>AC 원문 인용(EXT-005): R35/AC-R35-10-3 「곳」 다섯 경우 — "이름 룰이 객체 · 배열 통째를 가림 = 1 / regex 가 한
 * 글자열에서 세 번 맞음 = 3 / 이름 룰 여럿이 맞는 키 = 첫 룰에만 1 / 값이 null = 0 / 꺼진 룰 = 세지 않음"(설계 DD-R35-04 ·
 * 서버 조각 K-1~K-9). 시험 룰 목록 r0~r3 은 서버 조각 §3 그대로. 각 시험은 대조 앞에 ruleCounts 길이를 먼저 단언한다
 * (기대값이 전부 0 인 행이 빈 배열로 통과하지 않게).
 */
class MaskingEngineCountsTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final String JSON = "application/json";

    private static MaskingRule field(String pattern) {
        return new MaskingRule("f-" + pattern, MaskingRuleType.FIELD_NAME, pattern, MaskingStrategy.FULL, true);
    }

    private static MaskingRule regex(String pattern, MaskingStrategy strategy, boolean enabled) {
        return new MaskingRule("r-" + pattern, MaskingRuleType.REGEX, pattern, strategy, enabled);
    }

    /** r0 = 이름 룰 user|password FULL · r1 = 이름 룰 password FULL · r2 = regex \d{3} FULL · r3 = regex x FULL 꺼짐. */
    private static MaskingEngine kEngine() {
        return new MaskingEngine(List.of(
                field("user|password"),
                field("password"),
                regex("\\d{3}", MaskingStrategy.FULL, true),
                regex("x", MaskingStrategy.FULL, false)), MAPPER);
    }

    private static MaskResult countsOf(MaskingEngine engine, String body, String type, int slots) {
        MaskResult r = engine.maskWithCounts(body, type);
        assertEquals(slots, r.ruleCounts().length, "전제: ruleCounts 길이 = 생성자가 받은 룰 수");
        return r;
    }

    // ─── 「곳」 다섯 경우 (K-1 ~ K-6) ───────────────────────────────────────

    @Test
    void fieldRuleOnObjectCountsOne() {
        MaskResult r = countsOf(kEngine(), "{\"user\":{\"a\":\"111\",\"b\":[2]}}", JSON, 4);
        assertArrayEquals(new int[]{1, 0, 0, 0}, r.ruleCounts(), "통째 가림 = 1 · 속의 111 은 안 걷는다");
        assertEquals("{\"user\":\"***\"}", r.masked());
        assertEquals(List.of("/user"), r.maskedPointers());
    }

    @Test
    void regexThreeMatchesInOneStringReportsThree() {
        MaskResult r = countsOf(kEngine(), "{\"n\":\"111-222-333\"}", JSON, 4);
        assertArrayEquals(new int[]{0, 0, 3, 0}, r.ruleCounts());
        assertEquals("{\"n\":\"***-***-***\"}", r.masked());
        assertEquals(List.of("/n"), r.maskedPointers());
    }

    @Test
    void regexOneMatchReportsOne() {
        MaskResult r = countsOf(kEngine(), "{\"n\":\"a 123 b\"}", JSON, 4);
        assertArrayEquals(new int[]{0, 0, 1, 0}, r.ruleCounts());
    }

    @Test
    void regexZeroMatchReportsZero() {
        MaskResult r = countsOf(kEngine(), "{\"n\":\"no digits\"}", JSON, 4);
        assertArrayEquals(new int[]{0, 0, 0, 0}, r.ruleCounts());
        assertEquals(List.of(), r.maskedPointers(), "바뀐 값 0 → 빈 목록(null 아님)");
    }

    @Test
    void firstMatchingFieldRuleOnlyCounts() {
        MaskResult r = countsOf(kEngine(), "{\"password\":\"pw\"}", JSON, 4);
        assertArrayEquals(new int[]{1, 0, 0, 0}, r.ruleCounts(), "두 이름 룰이 맞아도 첫 룰 r0 에만 1");
    }

    @Test
    void nullValueCountsZero() {
        MaskResult r = countsOf(kEngine(), "{\"password\":null}", JSON, 4);
        assertArrayEquals(new int[]{0, 0, 0, 0}, r.ruleCounts());
        assertEquals("{\"password\":null}", r.masked());
        assertEquals(List.of(), r.maskedPointers());
    }

    @Test
    void disabledRuleSlotIsZero() {
        MaskResult r = countsOf(kEngine(), "{\"n\":\"xxx\"}", JSON, 4);
        assertArrayEquals(new int[]{0, 0, 0, 0}, r.ruleCounts(), "꺼진 r3 은 자리만 차지하고 0");
        assertEquals("{\"n\":\"xxx\"}", r.masked());
    }

    @Test
    void fieldRuleMatchWithSameTextCountsButAddsNoPointer() {
        MaskResult r = countsOf(kEngine(), "{\"password\":\"***\"}", JSON, 4);
        assertArrayEquals(new int[]{1, 0, 0, 0}, r.ruleCounts(), "이름 룰이 맞았으면 결과 글자가 같아도 1");
        assertEquals(List.of(), r.maskedPointers(), "글자가 같으면 강조 자리 0");
    }

    /** K-7 — 겹쳐 가림(열림 — 기본값 「합계 = 룰별 합」 · AC-R35-10-4): 룰마다 따로 센다. */
    @Test
    void overlappingRegexCountsEachRule() {
        MaskingEngine engine = new MaskingEngine(List.of(
                field("user|password"),
                field("password"),
                regex("\\d{6}-?\\d{7}", MaskingStrategy.PARTIAL, true),
                regex("\\*+", MaskingStrategy.FULL, true)), MAPPER);
        MaskResult r = countsOf(engine, "{\"s\":\"880101-1234567\"}", JSON, 4);
        assertArrayEquals(new int[]{0, 0, 1, 1}, r.ruleCounts());
        assertEquals("{\"s\":\"880***\"}", r.masked());
        assertEquals(List.of("/s"), r.maskedPointers());
    }

    // ─── JSON 이 아닌 길 (K-8 · K-9) ─────────────────────────────────────

    @Test
    void nonJsonBodyCountsRegexHits() {
        MaskResult r = countsOf(kEngine(), "a 111 b", "text/plain", 4);
        assertArrayEquals(new int[]{0, 0, 1, 0}, r.ruleCounts());
        assertEquals("a *** b", r.masked());
        assertNull(r.maskedPointers(), "JSON 이 아니면 Pointer 목록 = null");
    }

    @Test
    void malformedJsonFallsBackToRegexCounts() {
        MaskResult r = countsOf(kEngine(), "{bad 111", JSON, 4);
        assertArrayEquals(new int[]{0, 0, 1, 0}, r.ruleCounts());
        assertEquals("{bad ***", r.masked());
        assertNull(r.maskedPointers());
    }

    // ─── 빈 룰 · agent 길 (설계 정정 DVB-R35-1) ─────────────────────────

    /** text/plain 길: 빈 룰이면 regex 길에서 바로 나간다 → mask 가 받은 글자열 그 객체를 돌려준다. */
    @Test
    void emptyRulesTextPathReturnsSameInstance() {
        MaskingEngine engine = new MaskingEngine(List.of(), MAPPER);
        String body = new String("plain 111 body");
        assertSame(body, engine.mask(body, "text/plain"));
        assertEquals(0, engine.maskWithCounts(body, "text/plain").ruleCounts().length);
    }

    /** application/json 길: 빈 룰의 mask 결과 = 고치기 전 기대 글자 · maskWithCounts 와 같음. */
    @Test
    void emptyRulesJsonMaskTextUnchanged() {
        MaskingEngine engine = new MaskingEngine(List.of(), MAPPER);
        String body = "{ \"a\" : [1, \"x\"] }";
        assertEquals("{\"a\":[1,\"x\"]}", engine.mask(body, JSON));
        assertEquals(engine.mask(body, JSON), engine.maskWithCounts(body, JSON).masked());
    }

    // ─── 시간 한도 (EXT-006 시간 소스 주입 · 잠자기 0) ───────────────────

    @Test
    void maskWithCountsHonorsDeadline() {
        LongSupplier jumpsPastDeadline = new LongSupplier() {
            private boolean first = true;

            @Override
            public long getAsLong() {
                if (first) {
                    first = false;
                    return 0L;                 // 진입: deadline = 0 + 1s
                }
                return 2_000_000_000L;         // 이후 검사: 예산 넘음
            }
        };
        MaskingEngine engine = new MaskingEngine(
                List.of(regex("a+", MaskingStrategy.FULL, true)), MAPPER, 1000L, jumpsPastDeadline);
        assertThrows(RegexTimeoutException.class, () -> engine.maskWithCounts("a".repeat(2000), "text/plain"));
    }

    @Test
    void maskWithCountsMeasuresItsOwnDeadlinePerCall() {
        long[] now = {0L};
        MaskingEngine engine = new MaskingEngine(
                List.of(regex("a+", MaskingStrategy.FULL, true)), MAPPER, 1000L, () -> now[0]);
        engine.mask("a".repeat(2000), "text/plain");
        now[0] = 5_000_000_000L;   // 앞 호출의 deadline 은 지났지만 이 호출은 새로 잰다
        assertEquals("***", assertDoesNotThrow(() -> engine.maskWithCounts("a".repeat(2000), "text/plain")).masked());
    }

    /** 설계 정정 DVC-R35-07 — 깊이 1000(엔진 Jackson 2 한도 안) JSON 에서 두 호출 모두 던지지 않는다. */
    @Test
    void deepJsonAtEngineDepthLimitCountsWithoutError() {
        int depth = 1000;
        String body = "[".repeat(depth - 1) + "\"111\"" + "]".repeat(depth - 1);
        MaskingEngine engine = kEngine();
        String masked = assertDoesNotThrow(() -> engine.mask(body, JSON));
        MaskResult r = assertDoesNotThrow(() -> engine.maskWithCounts(body, JSON));
        assertEquals(masked, r.masked());
        assertArrayEquals(new int[]{0, 0, 1, 0}, r.ruleCounts());
        assertEquals(1, r.maskedPointers().size());
    }

    // ─── 두 메서드 글자 같음 (말뭉치 정본 · 설계 정정 DVC-R35-13 · DVB-R35-6) ───

    /**
     * 표본 = K 아홉 + 한글 · 이모지 · 따옴표 벗어남 셋 + DVB-R35-6 조건: 기본 룰 넷 + 커스텀 · JSON 아닌 글 · 깨진 JSON ·
     * 유형 둘(application/json · text/plain) · 두 유형 결과가 다른 본문 · 룰 순서 뒤집은 입력.
     */
    @Test
    void maskWithCountsMatchesMask() {
        List<MaskingRule> defaults = List.of(
                regex("\\d{6}-?\\d{7}", MaskingStrategy.PARTIAL, true),
                regex("\\d{4}-?\\d{4}-?\\d{4}-?\\d{4}", MaskingStrategy.PARTIAL, true),
                field("(?i)password"),
                field("(?i)(token|secret)"));
        List<MaskingRule> withCustom = new ArrayList<>(defaults);
        withCustom.add(regex("\\*+", MaskingStrategy.LENGTH_ONLY, true));
        withCustom.add(new MaskingRule("hash-email", MaskingRuleType.REGEX, "[a-z]+@[a-z]+\\.com",
                MaskingStrategy.HASH, true));
        List<MaskingRule> reversed = new ArrayList<>(withCustom);
        java.util.Collections.reverse(reversed);

        List<String> bodies = List.of(
                "{\"user\":{\"a\":\"111\",\"b\":[2]}}",
                "{\"n\":\"111-222-333\"}",
                "{\"password\":\"pw\"}",
                "{\"password\":null}",
                "{\"n\":\"xxx\"}",
                "{\"password\":\"***\"}",
                "{\"s\":\"880101-1234567\"}",
                "a 111 b",
                "{bad 111",
                "{\"이름\":\"홍길동 880101-1234567\",\"메모\":\"한글 값\"}",
                "{\"e\":\"😀 1234-5678-9012-3456 😀\",\"token\":\"😀\"}",
                "{\"q\":\"say \\\"hi\\\" kim@corp.com\",\"secret\":{\"deep\":[1,2]}}",
                "{\"ssn\":\"880101-1234567\",\"cardNumber\":\"1234-5678-9012-3456\",\"password\":\"hunter2\",\"token\":\"eyJhbGc\"}",
                "  {\"spaced\" : \"880101-1234567\" }  ",
                "[1, true, null, \"880101-1234567\", {\"Password\": 42}]");
        int differingTypes = 0;
        int differingOrder = 0;
        for (List<MaskingRule> rules : List.of(defaults, withCustom, reversed)) {
            MaskingEngine engine = new MaskingEngine(rules, MAPPER);
            for (String body : bodies) {
                for (String type : List.of(JSON, "text/plain")) {
                    assertEquals(engine.mask(body, type), engine.maskWithCounts(body, type).masked(),
                            "두 메서드 글자 같음 — " + type + " " + body);
                }
                if (!engine.mask(body, JSON).equals(engine.mask(body, "text/plain"))) {
                    differingTypes++;
                }
            }
        }
        MaskingEngine forward = new MaskingEngine(withCustom, MAPPER);
        MaskingEngine backward = new MaskingEngine(reversed, MAPPER);
        for (String body : bodies) {
            if (!forward.mask(body, JSON).equals(backward.mask(body, JSON))) {
                differingOrder++;
            }
        }
        // 전제 단언: 표본이 「유형에 따라 다른 본문」과 「룰 순서에 따라 다른 본문」을 실제로 담고 있다.
        assertNotEquals(0, differingTypes, "두 유형 결과가 다른 본문이 하나 이상 있어야 한다");
        assertNotEquals(0, differingOrder, "룰 순서를 뒤집으면 결과가 다른 본문이 하나 이상 있어야 한다");
    }

    // ─── Pointer (강조 자리 · 덩이 I) ─────────────────────────────────────

    @Test
    void pointerEscapesSlashAndTilde() {
        MaskResult r = countsOf(kEngine(), "{\"a/b~c\":\"111\"}", JSON, 4);
        assertEquals(List.of("/a~1b~0c"), r.maskedPointers(), "'~' → ~0 먼저, '/' → ~1 다음");
    }

    @Test
    void pointersFollowDocumentOrderWithArrayIndexes() {
        MaskResult r = countsOf(kEngine(), "{\"list\":[\"ok\",\"111\",{\"password\":1}],\"n\":\"222\"}", JSON, 4);
        assertEquals(List.of("/list/1", "/list/2/password", "/n"), r.maskedPointers());
        assertArrayEquals(new int[]{1, 0, 2, 0}, r.ruleCounts());
    }

    @Test
    void topLevelStringValueHasEmptyPointer() {
        MaskResult r = countsOf(kEngine(), "\"111\"", JSON, 4);
        assertEquals("\"***\"", r.masked());
        assertEquals(List.of(""), r.maskedPointers(), "맨 위 값의 Pointer = 빈 글자");
    }

    // ─── 경로 글자 합 상한 (CX-1 = SEC-R35-05 · 자원 한도) ───────────────────

    /** 기본 룰 password 와 같은 무늬의 이름 룰 하나. */
    private static MaskingEngine pwdEngine() {
        return new MaskingEngine(List.of(field("password|passwd|pwd")), MAPPER);
    }

    /** 긴 키 아래 {"pwd":1} 를 n 개 — 값마다 같은 긴 상위 경로가 붙는다(보안 실측 표본 꼴). */
    static String longKeySample(int keyLength, int values) {
        StringBuilder sb = new StringBuilder("{\"").append("~".repeat(keyLength)).append("\":[");
        for (int i = 0; i < values; i++) {
            sb.append(i == 0 ? "" : ",").append("{\"pwd\":1}");
        }
        return sb.append("]}").toString();
    }

    @Test
    void longPathSampleDropsPointersButKeepsCountsAndText() {
        MaskingEngine engine = pwdEngine();
        String body = longKeySample(32_700, 3_282);
        assertTrue(body.length() <= 65_536, "전제: 프리뷰 표본 상한 안");
        MaskResult r = engine.maskWithCounts(body, JSON);
        assertNull(r.maskedPointers(), "경로 글자 합이 상한을 넘으면 강조만 끈다");
        assertArrayEquals(new int[]{3_282}, r.ruleCounts(), "수 = 값 개수");
        assertEquals(engine.mask(body, JSON), r.masked(), "글자는 mask() 와 같다");
    }

    @Test
    void shortKeySampleKeepsAllPointers() {
        String body = longKeySample(5, 3_282);
        MaskResult r = pwdEngine().maskWithCounts(body, JSON);
        assertEquals(3_282, r.maskedPointers().size(), "짧은 키는 경로가 그대로 실린다");
        assertEquals("/~0~0~0~0~0/3281/pwd", r.maskedPointers().get(3_281));
        assertArrayEquals(new int[]{3_282}, r.ruleCounts());
    }

    /**
     * 경계(S-66): 경로 글자 합 = 상한이면 싣고 · 상한 + 1 이면 끈다. 키 하나는 Jackson 이름 길이 한도(5만 자) 안이어야
     * 하므로 경로 1,024자(= "/" + 키 1,023자) 1,023개 + 마지막 경로 1,024자 또는 1,025자로 합을 맞춘다.
     */
    @Test
    void pointerCharCapBoundary() {
        MaskResult at = kEngine().maskWithCounts(capSample(1_023), JSON);
        assertEquals(1_024, at.maskedPointers().size(), "합 = 상한 → 싣는다");
        MaskResult over = kEngine().maskWithCounts(capSample(1_024), JSON);
        assertNull(over.maskedPointers(), "합 = 상한 + 1 → 끈다");
        assertArrayEquals(new int[]{0, 0, 1_024, 0}, over.ruleCounts());
    }

    private static String capSample(int lastKeyLength) {
        assertEquals(1_024 * 1_024, MaskingEngine.MAX_POINTER_CHARS, "전제: 표본 셈이 기대는 상한 값");
        StringBuilder sb = new StringBuilder("{");
        for (int i = 0; i < 1_023; i++) {
            sb.append("\"").append(String.format("%04d", i)).append("k".repeat(1_019)).append("\":\"111\",");
        }
        return sb.append("\"z").append("k".repeat(lastKeyLength - 1)).append("\":\"111\"}").toString();
    }
}
