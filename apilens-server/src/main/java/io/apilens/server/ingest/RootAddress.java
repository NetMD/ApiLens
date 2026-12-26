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

/**
 * Builds the values the trace summary takes from its root span: the address ({@code "GET /orders/{id}"}) and the
 * capped operation name. Pure functions — no database, no Spring.
 *
 * <p>[Phase R36] R36/AC-R36-02-5 · 02-6 · 07-1 · 07-2 — 사용자 명시 비협상 결정(UD-R36-3 「목록 · 검색의 주소 = 경로 틀 ·
 * 쿼리 문자열은 저장 안 함」). 길이 상한과 모양 규칙은 이 파일 한 곳에만 둔다(설계 DSN-R36-2 · 3). 길이 단위 =
 * {@code String.length()} · 경계 = 넘으면(&gt;) 처분.
 *
 * <p>★한계: 경로 틀 자리에 값이 든 실제 경로가 오면 모양으로는 못 가른다 — 그 글자가 주소가 된다(우리 agent 는 경로 틀
 * 속성에서만 읽는다 · 다른 송신자가 보낸 값은 못 막는다). 정규식에 {@code ?} 가 든 경로 틀은 쿼리 문자열과 모양이 같아
 * 주소가 비고 이름으로 보인다. 둘째의 틀리는 방향 = 주소가 비는 쪽.
 */
final class RootAddress {

    static final int NAME_MAX_CHARS = 1_000;
    static final int METHOD_MAX_CHARS = 16;
    static final int ROUTE_MAX_CHARS = 512;
    static final String SEPARATOR = " ";

    private RootAddress() {
    }

    /**
     * Returns {@code method + " " + route}, or {@code null} when either part does not look like an HTTP method or a
     * route template. A route over the length cap yields {@code null} as well — a cut route would be a wrong address.
     */
    static String of(Object method, Object route) {
        return method instanceof String m && route instanceof String r && isMethod(m) && isRoute(r)
                ? m + SEPARATOR + r
                : null;
    }

    /** Cuts a name over {@link #NAME_MAX_CHARS}; never leaves half of a surrogate pair at the end. */
    static String capName(String name) {
        if (name == null || name.length() <= NAME_MAX_CHARS) {
            return name;
        }
        int end = Character.isHighSurrogate(name.charAt(NAME_MAX_CHARS - 1)) ? NAME_MAX_CHARS - 1 : NAME_MAX_CHARS;
        return name.substring(0, end);
    }

    private static boolean isMethod(String m) {
        return !m.isEmpty() && m.length() <= METHOD_MAX_CHARS && m.chars().allMatch(c -> c >= 'A' && c <= 'Z');
    }

    private static boolean isRoute(String r) {
        return r.length() <= ROUTE_MAX_CHARS && r.startsWith("/") && r.chars().noneMatch(RootAddress::isRejected);
    }

    /** 쿼리 · 조각 표시와 제어 문자, 그리고 줄 끝 문자(U+0085 · U+2028 · U+2029 포함). */
    private static boolean isRejected(int c) {
        return c == '?' || c == '#' || c <= 0x1F || c == 0x7F || c == 0x85 || c == 0x2028 || c == 0x2029;
    }
}
