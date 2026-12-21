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

import io.apilens.server.masking.dto.PreviewResponse.MaskedSpan;
import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.core.ObjectReadContext;
import tools.jackson.core.json.JsonFactory;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.Iterator;
import java.util.List;

/**
 * Maps the JSON Pointers of changed values (from {@code MaskResult.maskedPointers}) to {@code [start, end)} spans
 * inside the masked text, in UTF-16 code units, each covering the whole string value including its quotes.
 *
 * <p>Returns {@code null} (highlight off — counts stay) when the pointers are {@code null} (body not handled as
 * JSON), when the number of located spans differs from the number of pointers (parser failure included), or when
 * spans overlap, are out of order, or do not start and end with a quote. Stateless; uses the server's Jackson 3
 * streaming parser only.
 *
 * <p>// [Phase R35] R35/AC-R35-10-18/AC-R35-10-19 — 강조는 곁 정보다: 어떤 실패도 프리뷰를 깨지 않고 강조만 끈다
 * // (설계 DD-R35-05 · 서버 조각 L-1~L-8 · 끄는 조건 넷). 한계: 깊이 501~1000 JSON 은 엔진(Jackson 2 · 1000)은
 * // 가리고 이 부품(Jackson 3 · 500)은 예외 → 강조만 꺼지고 수는 남는다(설계 정정 DVB-R35-7). 강조 자리가 없다고
 * // 안 가려진 것이 아니다. Pointer 바꿈 규칙('~' → ~0 먼저, '/' → ~1 다음)은 공유 엔진과 한 벌 더 같은 것을 지닌다.
 */
final class MaskedSpanLocator {

    private static final JsonFactory FACTORY = new JsonFactory();

    private MaskedSpanLocator() {
    }

    static List<MaskedSpan> locate(String masked, List<String> pointers) {
        if (pointers == null) {
            return null;                       // L-1: JSON 아님 또는 풀기 실패
        }
        if (pointers.isEmpty()) {
            return List.of();                  // L-2: 강조할 것 없음(null 아님)
        }
        try {
            return scan(masked, pointers);
        } catch (RuntimeException e) {
            return null;                       // 파서 예외도 「찾은 수 ≠ N」으로 접는다(L-6)
        }
    }

    private static List<MaskedSpan> scan(String masked, List<String> pointers) {
        List<MaskedSpan> spans = new ArrayList<>();
        Deque<Frame> path = new ArrayDeque<>();
        int k = 0;
        // L-3: 글자열에서 파서를 만든다 — 자리 단위가 UTF-16 코드 단위가 되게(바이트로 바꾸지 않는다).
        try (JsonParser parser = FACTORY.createParser(ObjectReadContext.empty(), masked)) {
            JsonToken token;
            while ((token = parser.nextToken()) != null) {
                switch (token) {
                    case START_OBJECT -> {
                        nextArraySlot(path);
                        path.push(new Frame(false));
                    }
                    case START_ARRAY -> {
                        nextArraySlot(path);
                        path.push(new Frame(true));
                    }
                    case END_OBJECT, END_ARRAY -> path.pop();
                    case PROPERTY_NAME -> path.peek().key = parser.currentName();
                    default -> {
                        nextArraySlot(path);
                        // L-5: 가려진 값은 언제나 글자 값이다 — 쌓인 경로가 다음 Pointer 와 같으면 조각을 더한다.
                        if (token == JsonToken.VALUE_STRING && k < pointers.size()
                                && pointerOf(path).equals(pointers.get(k))) {
                            int start = (int) parser.currentTokenLocation().getCharOffset();
                            spans.add(new MaskedSpan(start, closingQuoteEnd(masked, start)));
                            k++;
                        }
                    }
                }
            }
        }
        if (k != pointers.size()) {
            return null;                       // L-6: 조각 수 ≠ Pointer 수
        }
        int previousEnd = 0;
        for (MaskedSpan span : spans) {        // L-7: 겹침 · 차례 · 모양
            if (span.start() < previousEnd || span.end() > masked.length() || span.end() - span.start() < 2
                    || masked.charAt(span.start()) != '"' || masked.charAt(span.end() - 1) != '"') {
                return null;
            }
            previousEnd = span.end();
        }
        return List.copyOf(spans);             // L-8
    }

    private static void nextArraySlot(Deque<Frame> path) {
        Frame top = path.peek();
        if (top != null && top.array) {
            top.index++;
        }
    }

    private static String pointerOf(Deque<Frame> path) {
        StringBuilder sb = new StringBuilder();
        for (Iterator<Frame> it = path.descendingIterator(); it.hasNext(); ) {
            Frame frame = it.next();
            sb.append('/').append(frame.array ? Integer.toString(frame.index) : pointerToken(frame.key));
        }
        return sb.toString();
    }

    /** JSON Pointer token (RFC 6901) — '~' first, then '/'. Same rule as the shared engine. */
    static String pointerToken(String key) {
        return key.replace("~", "~0").replace("/", "~1");
    }

    /** Index just after the closing quote; skips backslash escapes. No closing quote → past the end (L-7 rejects). */
    private static int closingQuoteEnd(String text, int openingQuote) {
        for (int i = openingQuote + 1; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c == '\\') {
                i++;
            } else if (c == '"') {
                return i + 1;
            }
        }
        return text.length() + 1;
    }

    private static final class Frame {
        final boolean array;
        int index = -1;
        String key;

        Frame(boolean array) {
            this.array = array;
        }
    }
}
