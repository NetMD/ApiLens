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
package io.apilens.server.masking.dto;

import java.util.List;

/**
 * Response of {@code POST /v1/masking-rules/preview}.
 *
 * <p>{@code sample} 은 입력 원문 echo (UX §9 요구 ② 응답 동봉 채택 — 기본 샘플 모드의
 * Before/After 동시 표시 성립, Design §3.1.5).
 *
 * <p>The three count fields are additive (older clients ignore them). {@code null} means "unknown":
 * all three are {@code null} when counting failed (second engine call failed or its text differed from
 * {@code masked}); only {@code maskedSpans} is {@code null} when the body was not handled as JSON or the
 * span locator could not map every changed value. Keys are kept with a {@code null} value (no
 * {@code @JsonInclude}).
 *
 * <p>// [Phase R35] R35/AC-R35-10-8/AC-R35-10-9 — 새 칸 이름은 기획 이름 그대로(설계 DD-R35-08). 겹쳐 가림 셈 =
 * // 열림 — 기본값 「합계 = 룰별 합」(AC-R35-10-4): maskedCount = ruleHits 의 count 합.
 *
 * @param sample      마스킹 전 원문 (echo)
 * @param masked      공유 엔진(MaskingEngine) 적용 결과 — agent/server/프리뷰 3자 동일 엔진 (AC-B3-3)
 * @param contentType 적용된 content type
 * @param maskedCount sum of {@code ruleHits[].count}; {@code null} = unknown
 * @param ruleHits    one entry per rule that is enabled for this preview (disabled rules are omitted, enabled
 *                    rules with no hit carry {@code 0}); {@code null} = unknown
 * @param maskedSpans changed values inside {@code masked} as {@code [start, end)} in UTF-16 code units, each
 *                    covering the whole JSON string value including its quotes, in document order;
 *                    {@code null} = unknown or not applicable (a missing span does not mean "not masked")
 */
public record PreviewResponse(
        String sample,
        String masked,
        String contentType,
        Integer maskedCount,
        List<RuleHit> ruleHits,
        List<MaskedSpan> maskedSpans
) {

    /**
     * Hits of one rule in this preview.
     *
     * @param ruleId rule id ({@code masking_rules.rule_id})
     * @param count  field-name rule: masked non-null values (first matching rule only); regex rule: matches replaced
     */
    public record RuleHit(long ruleId, int count) {
    }

    /**
     * One changed value inside {@code masked}.
     *
     * @param start index of the opening quote (UTF-16 code units)
     * @param end   index just after the closing quote (exclusive)
     */
    public record MaskedSpan(int start, int end) {
    }
}
