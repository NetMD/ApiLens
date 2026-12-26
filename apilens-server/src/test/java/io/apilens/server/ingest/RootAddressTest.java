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
package io.apilens.server.ingest;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

/** [Phase R36] R36/AC-R36-02-6 · 07-1 · 07-2 — 주소의 모양 검사와 길이 경계. */
class RootAddressTest {

    @Test
    void joinsMethodAndRouteUpToBothLengthBoundaries() {
        assertEquals("GET /", RootAddress.of("GET", "/"));
        assertEquals("GET /a b/{id}/100%_x", RootAddress.of("GET", "/a b/{id}/100%_x"));
        String method = "M".repeat(16);
        String route = "/" + "r".repeat(511);
        assertEquals(method + " " + route, RootAddress.of(method, route));
        assertNull(RootAddress.of(method + "M", "/a"), "메서드 17글자");
        assertNull(RootAddress.of("GET", route + "r"), "경로 틀 513글자 — 자르지 않고 비운다");
    }

    @Test
    void rejectsAnythingThatDoesNotLookLikeAnAddress() {
        for (Object method : new Object[]{null, "", "get", "GET ", "GE\nT", "ＧＥＴ", 1}) {
            assertNull(RootAddress.of(method, "/a"), "메서드 " + method);
        }
        for (Object route : new Object[]{null, "", "a", " /a", "http://h/a", 1, "/a?b", "/a#b", "/a\u0000", "/a\tb", "/a\u001f",
                "/a\u007f", "/a\nb", "/a\rb", "/a\u0085b", "/a b", "/a b"}) {
            assertNull(RootAddress.of("GET", route), "경로 틀 " + route);
        }
    }

    @Test
    void cutsOnlyNamesOverTheCapAndKeepsSurrogatePairsWhole() {
        assertNull(RootAddress.capName(null));
        assertEquals("n".repeat(1_000), RootAddress.capName("n".repeat(1_000)));
        assertEquals("n".repeat(1_000), RootAddress.capName("n".repeat(1_001)));
        assertEquals("n".repeat(999), RootAddress.capName("n".repeat(999) + "😀"), "쌍의 앞쪽에서 끊기면 한 글자 덜");
        assertEquals("n".repeat(998) + "😀", RootAddress.capName("n".repeat(998) + "😀x"), "쌍이 다 들면 그대로");
    }
}
