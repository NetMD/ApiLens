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
package io.apilens.agent.instrument;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import javax.tools.ToolProvider;
import java.net.URL;
import java.net.URLClassLoader;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** [Phase R36] R36/AC-R36-01-2 · 5 · 10 · 11 · 12 — 주소 읽기의 순수 함수와, 컨테이너 없이 지어낸 요청. */
class ServletRequestSupportTest {

    private static final int MAX = ClientHttpSupport.PATH_MAX_CHARS;
    private static final String PATTERN = "org.springframework.web.servlet.HandlerMapping.bestMatchingPattern";

    @AfterEach
    void clearRequest() {
        RequestContextHolder.resetRequestAttributes();
    }

    @Test
    void stripsPathParametersPerSegment() {
        assertEquals("/a/b/c", ServletRequestSupport.stripPathParams("/a;x=1/b;y=2;z/c"));
        assertEquals("/a/", ServletRequestSupport.stripPathParams("/a/;jsessionid=9"));
        assertEquals("/a%3Bb", ServletRequestSupport.stripPathParams("/a%3Bb"));
        assertNull(ServletRequestSupport.stripPathParams(null));
    }

    /** 머리를 안 준 앱에서는 서블릿 경로가 실제 경로 전체다 — 그 값이 경로 틀에 섞이지 않는다. */
    @Test
    void joinsPrefixesOnlyWhenTheyArePrefixes() {
        assertEquals("/orders/{id}", ServletRequestSupport.routeOf("", "/orders/41", null, "/orders/{id}"));
        assertEquals("/ctx/svc/orders/{id}",
                ServletRequestSupport.routeOf("/ctx;x=1", "/svc;y=2", "/orders/41", "/orders/{id}"));
        assertEquals("/ctx", ServletRequestSupport.routeOf("/ctx", "", null, ""));
        assertEquals("/", ServletRequestSupport.routeOf("", "", null, ""));
        assertEquals("/{id:a;b}", ServletRequestSupport.routeOf(null, null, null, "/{id:a;b}"), "경로 틀 자체는 안 건드림");
        assertNull(ServletRequestSupport.routeOf("/ctx", "/svc", "/x", new Object()), "글자열이 아니면 없음");
    }

    @Test
    void leavesRouteToTheHandlerMethod() {
        assertTrue(ServletRequestSupport.routeBelongsTo("order", "order"));
        assertFalse(ServletRequestSupport.routeBelongsTo("order", "failed"));
        assertTrue(ServletRequestSupport.routeBelongsTo(null, "failed"), "처리기를 못 읽으면 단다");
    }

    /** AC-R36-01-10 — 상한과 같으면 그대로 · 하나 넘으면 상한까지 · 대리 쌍은 가르지 않음. 세 속성 모두에 걸린다. */
    @Test
    void capsEveryAddressValueAtTheSameLength() {
        assertEquals(MAX, ServletRequestSupport.cap("a".repeat(MAX)).length());
        assertEquals("a".repeat(MAX), ServletRequestSupport.cap("a".repeat(MAX + 1)));
        String pair = "😀";
        assertEquals("a".repeat(MAX - 1), ServletRequestSupport.cap("a".repeat(MAX - 1) + pair));
        assertEquals("a".repeat(MAX - 2) + pair, ServletRequestSupport.cap("a".repeat(MAX - 2) + pair + "b"));

        String longPath = "/" + "p".repeat(MAX);
        MockHttpServletRequest request = new MockHttpServletRequest("M".repeat(MAX + 1), longPath);
        request.setAttribute(PATTERN, longPath);
        Map<String, Object> entry = read(request);
        assertEquals(3, entry.size());
        entry.forEach((key, value) -> assertEquals(MAX, value.toString().length(), key));
    }

    /** AC-R36-01-5 — 경로 틀이 없으면 그 칸만 비고, 실제 경로가 대신하지 않는다. */
    @Test
    void leavesRouteOutWhenNoPatternMatched() {
        assertEquals(Map.of("http.method", "POST", "http.url", "/orders/41"),
                read(new MockHttpServletRequest("POST", "/orders/41")));
    }

    @Test
    void returnsNullWithoutRequest() {
        assertNull(ServletRequestSupport.readEntry(getClass(), "order"), "요청 문맥 없음(예약 작업)");
        assertNull(ServletRequestSupport.readEntry(String.class, "order"), "Spring 이 안 보이는 로더");
    }

    /** AC-R36-01-12 — 가짜 javax 타입(다른 로더 · 비공개 요청 구현)에서도 세 값이 jakarta 때와 같다. */
    @Test
    void readsTheSameValuesFromJavaxRequests(@TempDir Path dir) throws Exception {
        Class<?> controller = compile(dir, Map.of(
                "javax/servlet/http/HttpServletRequest", """
                        package javax.servlet.http;
                        public interface HttpServletRequest { String getMethod(); String getRequestURI(); String getContextPath();
                          String getServletPath(); String getPathInfo(); Object getAttribute(String name); }""",
                "org/springframework/web/context/request/ServletRequestAttributes", """
                        package org.springframework.web.context.request;
                        public class ServletRequestAttributes { public javax.servlet.http.HttpServletRequest getRequest() { return new Hidden(); } }
                        class Hidden implements javax.servlet.http.HttpServletRequest {
                          public String getMethod() { return "GET"; } public String getRequestURI() { return "/ctx/svc/orders/41"; }
                          public String getContextPath() { return "/ctx"; } public String getServletPath() { return "/svc"; }
                          public String getPathInfo() { return "/orders/41"; }
                          public Object getAttribute(String name) { return name.endsWith(".bestMatchingPattern") ? "/orders/{id}" : null; } }""",
                "org/springframework/web/context/request/RequestContextHolder", """
                        package org.springframework.web.context.request;
                        public class RequestContextHolder { public static Object getRequestAttributes() { return new ServletRequestAttributes(); } }""",
                "legacy/LegacyController", "package legacy; public class LegacyController { }"));

        assertEquals(Map.of("http.method", "GET", "http.url", "/ctx/svc/orders/41", "http.route", "/ctx/svc/orders/{id}"),
                ServletRequestSupport.readEntry(controller, "order"));
    }

    private Map<String, Object> read(MockHttpServletRequest request) {
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
        return ServletRequestSupport.readEntry(getClass(), "order");
    }

    private static Class<?> compile(Path dir, Map<String, String> sources) throws Exception {
        List<String> args = new ArrayList<>(List.of("-cp", dir.toString(), "-d", dir.toString()));
        for (Map.Entry<String, String> source : sources.entrySet()) {
            Path file = dir.resolve(source.getKey() + ".java");
            Files.createDirectories(file.getParent());
            args.add(Files.writeString(file, source.getValue()).toString());
        }
        assertEquals(0, ToolProvider.getSystemJavaCompiler().run(null, null, null, args.toArray(String[]::new)));
        return new URLClassLoader(new URL[]{dir.toUri().toURL()}, ClassLoader.getPlatformClassLoader())
                .loadClass("legacy.LegacyController");
    }
}
