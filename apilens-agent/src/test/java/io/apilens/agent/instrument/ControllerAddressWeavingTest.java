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

import com.example.addressprobe.ProbeController;
import io.apilens.agent.transport.SpanQueue;
import io.apilens.common.Span;
import io.apilens.common.SpanKind;
import io.apilens.common.SpanStatus;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import net.bytebuddy.agent.ByteBuddyAgent;
import net.bytebuddy.agent.builder.AgentBuilder;
import net.bytebuddy.agent.builder.ResettableClassFileTransformer;
import org.apache.catalina.Context;
import org.apache.catalina.Wrapper;
import org.apache.catalina.startup.Tomcat;
import org.apache.tomcat.util.descriptor.web.FilterDef;
import org.apache.tomcat.util.descriptor.web.FilterMap;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.DispatcherServlet;

import java.io.InputStream;
import java.lang.instrument.Instrumentation;
import java.net.HttpURLConnection;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * [Phase R36] 진짜 Tomcat 과 DispatcherServlet 을 지나는 요청의 주소 — production 과 같은 조각(baseBuilder ·
 * ignoreMatcher · withControllers)으로 끼운다. Boot 로 띄우지 않는다(운영 포트 · 상대 경로 DB 를 안 건드림).
 * 컨트롤러가 돌아온 뒤에야 응답이 나가므로 응답을 받았으면 구간은 이미 대기열에 있다.
 *
 * <p>R36/AC-R36-01-1 원문: "들어온 요청의 뿌리 구간에 메서드 · 실제 경로 · 경로 틀이 남는다. 컨트롤러 인자에 요청
 * 객체가 없어도 같다"
 */
class ControllerAddressWeavingTest {

    private static final Set<String> ADDRESS_KEYS = Set.of("http.method", "http.url", "http.route");

    @TempDir
    static Path tempDir;

    private static Tomcat tomcat;
    private static Instrumentation inst;
    private static ResettableClassFileTransformer woven;

    private SpanQueue queue;

    @BeforeAll
    static void startTomcat() throws Exception {
        tomcat = new Tomcat();
        tomcat.setSilent(true);
        tomcat.setBaseDir(tempDir.toString());
        tomcat.setPort(0);
        tomcat.getConnector().setProperty("address", "127.0.0.1");
        Context root = mount("", "/");
        FilterDef veil = new FilterDef();
        veil.setFilterName("veil");
        veil.setFilter((req, res, chain) -> chain.doFilter(new Veiled((HttpServletRequest) req), res));
        root.addFilterDef(veil);
        FilterMap veilMap = new FilterMap();
        veilMap.setFilterName("veil");
        veilMap.addURLPattern("/veiled/*");
        root.addFilterMap(veilMap);
        mount("/ctx", "/svc/*");
        tomcat.start();

        inst = ByteBuddyAgent.install();
        woven = InstrumentationInstaller.withControllers(InstrumentationInstaller.baseBuilder()
                .ignore(InstrumentationInstaller.ignoreMatcher(List.of()))).installOn(inst);
    }

    @AfterAll
    static void stopTomcat() throws Exception {
        assertTrue(woven.reset(inst, AgentBuilder.RedefinitionStrategy.RETRANSFORMATION), "변환 되돌림 실패");
        tomcat.stop();
        tomcat.destroy();
    }

    @BeforeEach
    void setup() {
        queue = new SpanQueue(64);
        InstrumentationInstaller.QUEUE = queue;
        InstrumentationInstaller.SERVICE_NAME = "test-service";
        InstrumentationInstaller.MASKING = null;
        InstrumentationInstaller.DEBUG = false;
        InstrumentationInstaller.REQUIRE_ENTRY_ROOT = false;
        InstrumentationInstaller.GATE_EXCLUDED_NAMES = Set.of();
    }

    @AfterEach
    void teardown() {
        InstrumentationInstaller.QUEUE = null;
    }

    /** AC-R36-01-1 — 요청 인자가 없는 메서드와 있는 메서드가 같은 꼴의 세 값을 남긴다. */
    @Test
    void recordsMethodPathAndRouteWithOrWithoutRequestArgument() throws Exception {
        get("/orders/41");
        assertAddress("/orders/41", "/orders/{id}", single());

        get("/orders/41/raw");
        assertAddress("/orders/41/raw", "/orders/{id}/raw", single());
    }

    /** AC-R36-01-2(UD-R36-3 비협상): "실제 경로에 쿼리 문자열과 `;` 뒤 글자가 없다" — 구간 속성 어디에도 없다. */
    @Test
    void keepsQueryAndPathParametersOutOfAttributes() throws Exception {
        get("/orders/41;x=1/raw;y=2?a=1");
        Span span = single();
        assertAddress("/orders/41/raw", "/orders/{id}/raw", span);
        String all = span.attributes().toString();
        assertFalse(all.contains("a=1") || all.contains("x=1") || all.contains("y=2"), all);
    }

    /** AC-R36-01-6 — 필터가 비공개 하위 꼴로 감싼 요청도 같은 한 꼴({@code /} 로 시작 · 전체 URL 아님)로 읽는다. */
    @Test
    void readsAddressThroughPrivateRequestWrapper() throws Exception {
        assertEquals(Veiled.class.getName(), get("/veiled/41"), "전제 — 컨트롤러가 감싼 요청을 받음");
        assertAddress("/veiled/41", "/veiled/{id}", single());
    }

    /** AC-R36-01-11 — 앱 경로 머리와 서블릿 경로 머리가 붙고, 실제 경로의 값은 경로 틀에 안 들어간다. */
    @Test
    void joinsContextAndServletPrefixes() throws Exception {
        get("/ctx;x=1/svc/orders/41");
        assertAddress("/ctx/svc/orders/41", "/ctx/svc/orders/{id}", single());
    }

    /** AC-R36-01-1 — 오류 처리 메서드의 구간은 메서드 · 실제 경로만 갖는다(같은 주소의 OK 줄이 하나 더 생기지 않음). */
    @Test
    void leavesRouteToTheMethodSpringPicked() throws Exception {
        assertEquals("handled", get("/broken/41"));
        List<Span> spans = drain();
        assertEquals(2, spans.size());
        assertEquals(SpanStatus.ERROR, spans.get(0).status());
        assertAddress("/broken/41", "/broken/{id}", spans.get(0));

        Span handler = spans.get(1);
        assertNull(handler.parentSpanId(), "전제 — 처리 메서드도 뿌리 구간");
        assertEquals(Map.of("http.method", "GET", "http.url", "/broken/41"), address(handler));
    }

    /** AC-R36-01-4 — 안쪽에서 부른 컨트롤러 메서드의 구간에는 주소 세 값이 없다. */
    @Test
    void keepsAddressOnRootSpanOnly() throws Exception {
        get("/nested/41");
        List<Span> spans = drain();
        assertEquals(2, spans.size());
        Span inner = spans.get(0);
        assertEquals(spans.get(1).spanId(), inner.parentSpanId(), "전제 — 뿌리가 아닌 컨트롤러 구간");
        assertEquals(Map.of(), address(inner));
        assertAddress("/nested/41", "/nested/{id}", spans.get(1));
    }

    // ─── 도우미 ─────────────────────────────────────────────────────────────

    /** 필터가 감싼 요청 — 비공개 하위 꼴(실행 클래스에서 메서드를 찾으면 접근 오류가 난다). */
    private static final class Veiled extends HttpServletRequestWrapper {
        Veiled(HttpServletRequest request) {
            super(request);
        }
    }

    private static Context mount(String contextPath, String mapping) {
        AnnotationConfigWebApplicationContext spring = new AnnotationConfigWebApplicationContext();
        spring.register(ProbeController.class);
        Context context = tomcat.addContext(contextPath, tempDir.toString());
        Wrapper dispatcher = Tomcat.addServlet(context, "dispatcher", new DispatcherServlet(spring));
        dispatcher.setLoadOnStartup(1);
        dispatcher.addMapping(mapping);
        return context;
    }

    private static String get(String path) throws Exception {
        URI uri = URI.create("http://127.0.0.1:" + tomcat.getConnector().getLocalPort() + path);
        HttpURLConnection connection = (HttpURLConnection) uri.toURL().openConnection();
        assertEquals(200, connection.getResponseCode(), path);
        try (InputStream body = connection.getInputStream()) {
            return new String(body.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    private static void assertAddress(String path, String route, Span span) {
        assertEquals(SpanKind.SERVER, span.spanKind());
        assertEquals(Map.of("http.method", "GET", "http.url", path, "http.route", route), address(span));
    }

    private static Map<String, Object> address(Span span) {
        Map<String, Object> out = new HashMap<>(span.attributes());
        out.keySet().retainAll(ADDRESS_KEYS);
        return out;
    }

    private Span single() {
        List<Span> spans = drain();
        assertEquals(1, spans.size());
        return spans.get(0);
    }

    private List<Span> drain() {
        List<Span> out = new ArrayList<>();
        queue.drainTo(out);
        return out;
    }
}
