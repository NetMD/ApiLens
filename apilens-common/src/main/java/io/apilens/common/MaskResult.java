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

import java.util.List;

/**
 * Result of {@link MaskingEngine#maskWithCounts(String, String)}.
 *
 * <p>// [Phase R35] R35/AC-R35-10-1/AC-R35-10-3 — 공개 표면에 Jackson 타입 0(agent 는 Jackson 2 를 relocate 하고
 * // server 는 Jackson 3 이라 공개 표면에 Jackson 타입이 나오면 엇갈린다 · 설계 DD-R35-02).
 *
 * <p>Note: {@code ruleCounts} is an array, so the record's generated {@code equals} does not compare its
 * contents — compare with {@code assertArrayEquals} in tests.
 *
 * @param masked         masked body — always equal to {@link MaskingEngine#mask(String, String)} for the same input
 * @param ruleCounts     per-rule hit count; length = number of rules passed to the engine constructor, indexed by
 *                       the position in that list. Disabled rules keep their slot and stay {@code 0}. A field-name
 *                       rule counts once per non-null value it replaces (first matching rule only); a regex rule
 *                       counts once per match (replacement)
 * @param maskedPointers JSON Pointers (RFC 6901) of the values whose text changed, in document order;
 *                       {@code null} when the body was not handled as JSON (non-JSON content type or parse failure)
 */
public record MaskResult(String masked, int[] ruleCounts, List<String> maskedPointers) {
}
