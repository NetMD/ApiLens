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
package io.apilens.server.masking;

import io.apilens.common.MaskResult;
import io.apilens.common.MaskingEngine;
import io.apilens.common.MaskingRule;
import io.apilens.common.MaskingRuleType;
import io.apilens.common.MaskingStrategy;
import io.apilens.server.masking.dto.PreviewResponse.MaskedSpan;
import io.apilens.server.support.TestMappers;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

/**
 * [Phase R35] R35/AC-R35-10-18/AC-R35-10-19 — 가려진 값 자리(UTF-16 코드 단위 · 따옴표 포함 값 통째)와 끄는 조건 넷
 * (JSON 아님 · 풀기 실패 · 수 다름 · 겹침/차례 어긋남 — 설계 DD-R35-05 · 서버 조각 L-1~L-8).
 *
 * <p>입력은 공유 엔진이 실제로 낸 결과 글자와 Pointer 목록을 쓴다(두 벌 바꿈 규칙이 같음도 함께 잰다).
 */
class MaskedSpanLocatorTest {

    private static final MaskingEngine ENGINE = new MaskingEngine(List.of(
            new MaskingRule("digits", MaskingRuleType.REGEX, "\\d{3}", MaskingStrategy.FULL, true),
            new MaskingRule("pw", MaskingRuleType.FIELD_NAME, "password", MaskingStrategy.FULL, true)),
            TestMappers.forMasking());

    /** 엔진으로 가리고 그 결과를 자리로 옮긴 뒤, 조각마다 가리키는 글자를 돌려준다(전제: 조각 목록이 null 아님). */
    private static List<String> spanTexts(String body) {
        MaskResult r = ENGINE.maskWithCounts(body, "application/json");
        List<MaskedSpan> spans = MaskedSpanLocator.locate(r.masked(), r.maskedPointers());
        assertEquals(r.maskedPointers().size(), spans.size(), "전제: Pointer 마다 조각 하나");
        return spans.stream().map(s -> r.masked().substring(s.start(), s.end())).toList();
    }

    @Test
    void koreanValueOffsetsInUtf16() {
        assertEquals(List.of("\"전화 ***\""), spanTexts("{\"이름\":\"홍길동\",\"n\":\"전화 111\"}"));
    }

    @Test
    void emojiValueOffsetsInUtf16() {
        assertEquals(List.of("\"😀 ***\"", "\"***\""), spanTexts("{\"e\":\"😀😀\",\"n\":\"😀 111\",\"password\":\"😀\"}"));
    }

    @Test
    void escapedQuoteValueOffsets() {
        assertEquals(List.of("\"say \\\"hi\\\" ***\""), spanTexts("{\"q\":\"say \\\"hi\\\" 111\",\"z\":\"\\\"\"}"));
    }

    @Test
    void pointerTokenRulesMatchEngine() {
        // 키에 '/' 와 '~' — 엔진 Pointer = /a~1b~0c → 조각 하나
        assertEquals(List.of("/a~1b~0c"), ENGINE.maskWithCounts("{\"a/b~c\":\"111\"}", "application/json").maskedPointers());
        assertEquals(List.of("\"***\""), spanTexts("{\"a/b~c\":\"111\"}"));
        assertEquals("a~1b~0c", MaskedSpanLocator.pointerToken("a/b~c"));
    }

    @Test
    void spanEndingAtBodyEndIsKept() {
        String masked = "\"***\"";
        assertEquals(List.of(new MaskedSpan(0, masked.length())), MaskedSpanLocator.locate(masked, List.of("")));
    }

    @Test
    void emptyPointersGiveEmptySpans() {
        assertEquals(List.of(), MaskedSpanLocator.locate("{\"a\":\"x\"}", List.of()));
    }

    // ─── 끄는 조건 넷 ─────────────────────────────────────────────────────

    @Test
    void nonJsonGivesNullSpans() {
        MaskResult r = ENGINE.maskWithCounts("a 111 b", "text/plain");
        assertNull(MaskedSpanLocator.locate(r.masked(), r.maskedPointers()));
    }

    @Test
    void malformedJsonGivesNullSpans() {
        MaskResult r = ENGINE.maskWithCounts("{bad 111", "application/json");
        assertNull(MaskedSpanLocator.locate(r.masked(), r.maskedPointers()), "엔진이 regex 길로 떨어지면 null");
        assertNull(MaskedSpanLocator.locate("{\"a\":\"***\"", List.of("/a", "/b")), "결과 글자를 못 읽으면 null");
    }

    @Test
    void countMismatchGivesNull() {
        assertNull(MaskedSpanLocator.locate("{\"a\":\"***\"}", List.of("/a", "/zzz")));
        assertNull(MaskedSpanLocator.locate("{\"a\":1}", List.of("/a")), "글자 값이 아니면 찾지 못한다");
    }

    @Test
    void overlapOrDisorderGivesNull() {
        assertNull(MaskedSpanLocator.locate("{\"a\":\"***\",\"b\":\"***\"}", List.of("/b", "/a")), "차례 어긋남");
        assertNull(MaskedSpanLocator.locate("{\"a\":\"***\"}", List.of("/a", "/a")), "같은 자리 두 번(겹침)");
    }
}
