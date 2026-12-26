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
package io.apilens.agent.instrument.advice;

import io.apilens.agent.instrument.AdviceSupport;
import io.apilens.agent.instrument.InstrumentationInstaller;
import io.apilens.agent.instrument.context.TraceContext;
import io.apilens.agent.transport.SpanQueue;
import io.apilens.common.Span;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.lang.reflect.Method;
import java.util.AbstractMap;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

/**
 * [Phase R20] R20/AC-01-8 — advice 4개 조기 단락(W-11 확정: diff 발생 채택 — "직렬화 후 폐기" 제거)
 * 단위 테스트. exit 가 SKIPPED/null frame 에서 "스택 pop 안 함 + enqueue 안 함" 을 지키고 예외 없이
 * 반환하는지 확인한다 — {@code JdbcAdvice} 전례 복제 4개 동일 형태.
 *
 * <p>advice 메서드는 weaving 전에는 평범한 public static 메서드라 직접 호출로 단위 검증 가능
 * (ByteBuddy inline 은 프로덕션 경로 — 여기서는 조기 단락 분기 자체를 잠근다).
 */
class AdviceEarlyExitTest {

    private SpanQueue queue;

    @BeforeEach
    void setup() {
        queue = new SpanQueue(16);
        InstrumentationInstaller.QUEUE = queue;
        InstrumentationInstaller.SERVICE_NAME = "test-service";
        InstrumentationInstaller.PAYLOAD_MAX_BYTES = 65_536;
        InstrumentationInstaller.MASKING = null;
        InstrumentationInstaller.DEBUG = false;
    }

    @AfterEach
    void teardown() {
        TraceContext.clear();
        AdviceSupport.markDbSpanExited(true);
        RequestContextHolder.resetRequestAttributes();
        InstrumentationInstaller.QUEUE = null;
    }

    /** ControllerAdvice.exit(SKIPPED) — enqueue 0 + 스택 불변 + 예외 0. */
    @Test
    void controllerExitShortCircuitsOnSkipped() {
        ControllerAdvice.exit(TraceContext.Frame.SKIPPED, new Object[]{"arg"}, "ret", null, "T", "m");
        assertEquals(0, drainCount());
        assertEquals(0, TraceContext.depth());
    }

    /** ControllerAdvice.exit(null) — 기존 null 처리와 동작 동등(enqueue 0). */
    @Test
    void controllerExitShortCircuitsOnNullFrame() {
        ControllerAdvice.exit(null, new Object[]{"arg"}, "ret", null, "T", "m");
        assertEquals(0, drainCount());
    }

    /** ServiceAdvice.exit(SKIPPED) — enqueue 0. */
    @Test
    void serviceExitShortCircuitsOnSkipped() {
        ServiceAdvice.exit(TraceContext.Frame.SKIPPED, new Object[]{"arg"}, "ret", null, "T", "m");
        assertEquals(0, drainCount());
        assertEquals(0, TraceContext.depth());
    }

    /** RepositoryAdvice.exit(SKIPPED) — enqueue 0. */
    @Test
    void repositoryExitShortCircuitsOnSkipped() {
        RepositoryAdvice.exit(TraceContext.Frame.SKIPPED, new Object[]{"arg"}, "ret", null, "T", "m");
        assertEquals(0, drainCount());
        assertEquals(0, TraceContext.depth());
    }

    /** MyBatisMapperAdvice.exit(SKIPPED) — 통일 형태 대체 후에도 enqueue 0(기존 null 단락과 동작 동등). */
    @Test
    void mapperExitShortCircuitsOnSkippedAndNull() throws Exception {
        Method method = String.class.getMethod("length");

        MyBatisMapperAdvice.exit(TraceContext.Frame.SKIPPED, method, new Object[]{}, "ret", null);
        MyBatisMapperAdvice.exit(null, method, new Object[]{}, "ret", null);

        assertEquals(0, drainCount());
        assertEquals(0, TraceContext.depth());
    }

    /** 조기 단락이 정상 frame 경로를 건드리지 않는다 — 정상 push→exit 은 여전히 1건 enqueue. */
    @Test
    void keepsNormalPathEnqueueingAfterShortCircuitAdded() {
        TraceContext.Frame frame = AdviceSupport.enter("com.acme.Svc#run", "INTERNAL");
        ServiceAdvice.exit(frame, new Object[]{}, null, null, "com.acme.Svc", "run");
        assertEquals(1, drainCount(), "정상 경로 회귀 0 — 조기 단락은 SKIPPED/null 에만 작동");
    }

    // ─── [Phase R36] R36/AC-R36-01-9 원문: "주소 읽기나 나올 때의 속성 조립이 실패해도 호스트 응답은 같고, 그 스레드의
    //     다음 요청은 자기 뿌리로 기록된다" — 직조 전 직접 부름이라 도우미가 던지면 시험이 그대로 받는다. ───

    /** ㉠ 들어갈 때 주소 읽기가 던짐 → 주소 없이 기록되고, 뒤 두 요청이 각각 뿌리. */
    @Test
    void recordsWithoutAddressWhenRequestReadFails() {
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(new MockHttpServletRequest("GET", "/orders/41") {
            @Override
            public String getRequestURI() {
                throw new IllegalStateException("host wrapper");
            }
        }));
        TraceContext.Frame frame = ControllerAdvice.enter("com.acme.Api", "get", this);
        assertNotNull(frame, "읽기가 실패해도 올린 구간은 돌려준다");
        assertNull(frame.entryAttributes);
        ControllerAdvice.exit(frame, new Object[0], null, null, "com.acme.Api", "get");
        assertNextTwoRequestsAreRoots();
    }

    /** ㉡ 나올 때 속성 조립이 던짐 → 그래도 구간을 정확히 한 번 꺼내고, 뒤 두 요청이 각각 뿌리. */
    @Test
    void popsExactlyOnceWhenAttributeAssemblyFails() {
        TraceContext.Frame frame = ControllerAdvice.enter("com.acme.Api", "get", this);
        frame.entryAttributes = new AbstractMap<>() {
            @Override
            public Set<Entry<String, Object>> entrySet() {
                throw new IllegalStateException("assembly");
            }
        };
        ControllerAdvice.exit(frame, new Object[0], null, null, "com.acme.Api", "get");
        assertNextTwoRequestsAreRoots();
    }

    /** 앞 요청의 구간 1 + 뒤 두 요청 — 매번 깊이 0 으로 돌아오고 셋 다 부모가 없다. */
    private void assertNextTwoRequestsAreRoots() {
        assertEquals(0, TraceContext.depth(), "실패한 요청의 구간이 스택에 남음");
        for (int i = 0; i < 2; i++) {
            TraceContext.Frame next = ControllerAdvice.enter("com.acme.Api", "next", this);
            ControllerAdvice.exit(next, new Object[0], null, null, "com.acme.Api", "next");
            assertEquals(0, TraceContext.depth());
        }
        List<Span> spans = drain();
        assertEquals(3, spans.size());
        spans.forEach(span -> assertNull(span.parentSpanId(), span.operationName()));
    }

    private int drainCount() {
        return drain().size();
    }

    private List<Span> drain() {
        List<Span> out = new ArrayList<>();
        queue.drainTo(out);
        return out;
    }
}
