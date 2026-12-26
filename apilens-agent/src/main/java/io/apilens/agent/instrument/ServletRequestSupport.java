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

import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Reads the address of the request the current thread is serving — method, path and route
 * pattern — for the root SERVER span.
 *
 * <p>Package-private on purpose: the only callers are {@link AdviceSupport} and tests. Spring and
 * servlet types are known by name only and looked up through the controller's own class loader
 * (in an executable jar the agent's loader cannot see them). Handles are taken from the
 * <em>public</em> interfaces: the concrete request is often a private wrapper, and a handle taken
 * from it would fail with an access error.
 */
final class ServletRequestSupport {

    // [Phase R36] R36/AC-R36-01-1 — 경로 틀 키. 메서드 · 실제 경로 키는 외부 호출 구간과 같은 이름을 쓴다.
    //   사용자 명시 비협상 결정(UD-R36-3 「경로 틀 · 실제 경로는 상세에만 · 쿼리 문자열은 저장 안 함」 · UD-R36-4
    //   「요청 헤더 보기 이번에 뺌」) — 이 파일이 요청에서 부르는 메서드는 RequestReader 의 여섯뿐이다.
    //   CLAUDE.md '아키텍처 핵심 원칙'(Trace 모델은 OpenTelemetry 호환) 인용.
    static final String KEY_ROUTE = "http.route";

    private static final String CONTEXT_HOLDER = "org.springframework.web.context.request.RequestContextHolder";
    private static final String SERVLET_ATTRIBUTES = "org.springframework.web.context.request.ServletRequestAttributes";
    private static final String HANDLER_METHOD = "org.springframework.web.method.HandlerMethod";
    /** [Phase R36] R36/AC-R36-01-12 — 요청 타입 후보. 앞의 것부터 본다. */
    private static final List<String> REQUEST_TYPES = List.of(
            "jakarta.servlet.http.HttpServletRequest", "javax.servlet.http.HttpServletRequest");

    private static final String PATTERN_ATTRIBUTE = "org.springframework.web.servlet.HandlerMapping.bestMatchingPattern";
    private static final String HANDLER_ATTRIBUTE = "org.springframework.web.servlet.HandlerMapping.bestMatchingHandler";

    /**
     * 컨트롤러 클래스마다 손잡이 묶음 한 벌. ClassValue 라 클래스가 내려가면 함께 사라진다(클래스 로더를 붙잡지
     * 않음). 못 찾은 결과도 남아 요청마다 다시 찾지 않는다.
     */
    private static final ClassValue<Handles> HANDLES = new ClassValue<>() {
        @Override
        protected Handles computeValue(Class<?> controllerType) {
            return Handles.lookup(controllerType.getClassLoader());
        }
    };

    private ServletRequestSupport() {
    }

    /** Handles into Spring as seen by one class loader. Any slot may be null. */
    private record Handles(Method currentAttributes, Method servletRequest, Method handlerMethod,
                           List<RequestReader> readers) {

        static Handles lookup(ClassLoader loader) {
            List<RequestReader> readers = new ArrayList<>(REQUEST_TYPES.size());
            for (String name : REQUEST_TYPES) {
                RequestReader reader = RequestReader.lookup(loader, name);
                if (reader != null) {
                    readers.add(reader);
                }
            }
            return new Handles(publicMethod(loader, CONTEXT_HOLDER, "getRequestAttributes"),
                    publicMethod(loader, SERVLET_ATTRIBUTES, "getRequest"),
                    publicMethod(loader, HANDLER_METHOD, "getMethod"),
                    readers);
        }

        /** The request bound to this thread, or null (scheduled job, other thread, no Spring MVC). */
        Object currentRequest() throws ReflectiveOperationException {
            if (currentAttributes == null || servletRequest == null) {
                return null;
            }
            Object attributes = currentAttributes.invoke(null);
            return servletRequest.getDeclaringClass().isInstance(attributes) ? servletRequest.invoke(attributes) : null;
        }

        /** Name of the method Spring picked for this request, or null when it cannot be read. */
        String handlerMethodName(Object handler) {
            try {
                return handlerMethod != null && handlerMethod.getDeclaringClass().isInstance(handler)
                        && handlerMethod.invoke(handler) instanceof Method m ? m.getName() : null;
            } catch (Throwable t) {
                return null;
            }
        }
    }

    /** The six request methods this class calls, resolved on the public servlet interface. */
    private record RequestReader(Class<?> type, Method method, Method uri, Method contextPath,
                                 Method servletPath, Method pathInfo, Method attribute) {

        static RequestReader lookup(ClassLoader loader, String typeName) {
            try {
                Class<?> type = Class.forName(typeName, false, loader);
                return new RequestReader(type, type.getMethod("getMethod"), type.getMethod("getRequestURI"),
                        type.getMethod("getContextPath"), type.getMethod("getServletPath"),
                        type.getMethod("getPathInfo"), type.getMethod("getAttribute", String.class));
            } catch (Throwable t) {
                return null;
            }
        }

        String text(Method getter, Object request) throws ReflectiveOperationException {
            return getter.invoke(request) instanceof String s ? s : null;
        }
    }

    private static Method publicMethod(ClassLoader loader, String typeName, String name) {
        try {
            return Class.forName(typeName, false, loader).getMethod(name);
        } catch (Throwable t) {
            return null;
        }
    }

    /**
     * Attributes of the request being served: {@code http.method}, {@code http.url} (path only) and
     * {@code http.route} (only when Spring matched a pattern for this very method). Never throws;
     * returns null when there is no readable request, and the span is then recorded without an address.
     */
    static Map<String, Object> readEntry(Class<?> controllerType, String methodName) {
        try {
            Handles handles = HANDLES.get(controllerType);
            Object request = handles.currentRequest();
            for (RequestReader r : handles.readers()) {
                if (!r.type().isInstance(request)) {
                    continue;
                }
                Map<String, Object> out = new HashMap<>();
                putIfPresent(out, ClientHttpSupport.KEY_METHOD, cap(r.text(r.method(), request)));
                putIfPresent(out, ClientHttpSupport.KEY_URL, cap(stripPathParams(r.text(r.uri(), request))));
                if (routeBelongsTo(handles.handlerMethodName(r.attribute().invoke(request, HANDLER_ATTRIBUTE)), methodName)) {
                    putIfPresent(out, KEY_ROUTE, cap(routeOf(r.text(r.contextPath(), request),
                            r.text(r.servletPath(), request), r.text(r.pathInfo(), request),
                            r.attribute().invoke(request, PATTERN_ATTRIBUTE))));
                }
                return out;
            }
        } catch (Throwable t) {
            // 조용히 — 주소 없이 기록한다. 호스트의 감싼 요청이 던져도 여기서 끝난다.
        }
        return null;
    }

    /**
     * [Phase R36] R36/AC-R36-01-1 — 경로 틀은 Spring 이 고른 처리기 메서드의 것이다. 같은 요청에서 그 앞뒤로 불리는
     * 다른 메서드({@code @ModelAttribute} · {@code @ExceptionHandler})에 달면 같은 주소의 줄이 하나 더 생긴다.
     * 처리기를 못 읽으면(null) 단다. 한계: 이름이 같은 겹쳐 쓴 메서드는 못 가른다 — 틀리는 방향은 줄이 하나 더 생기는 쪽이다.
     */
    static boolean routeBelongsTo(String handlerMethodName, String methodName) {
        return handlerMethodName == null || handlerMethodName.equals(methodName);
    }

    /**
     * [Phase R36] R36/AC-R36-01-11 — 앱 경로 머리 + 서블릿 경로 머리 + 경로 틀. {@code pathInfo} 가 null 이면 서블릿
     * 경로는 머리가 아니라 실제 경로 전체일 수 있어 붙이지 않는다(값이 주소에 섞이지 않게). 한계: 머리까지만 부른
     * 요청({@code /svc})은 {@code pathInfo} 가 null 이라 그 머리가 빠진다. 경로 틀이 글자열이 아니면 null.
     */
    static String routeOf(String contextPath, String servletPath, String pathInfo, Object pattern) {
        if (!(pattern instanceof String route)) {
            return null;
        }
        String context = contextPath == null ? "" : stripPathParams(contextPath);
        String servlet = servletPath == null || pathInfo == null ? "" : stripPathParams(servletPath);
        String full = context + servlet + route;
        return full.isEmpty() ? "/" : full;
    }

    /** [Phase R36] R36/AC-R36-01-2 — 구간마다 {@code ;} 뒤를 뗀다: {@code /a;x=1/b;y} → {@code /a/b}. */
    static String stripPathParams(String path) {
        if (path == null || path.indexOf(';') < 0) {
            return path;
        }
        StringBuilder out = new StringBuilder(path.length());
        boolean inParams = false;
        for (int i = 0; i < path.length(); i++) {
            char c = path.charAt(i);
            if (c == ';') {
                inParams = true;
            } else if (c == '/') {
                inParams = false;
            }
            if (!inParams) {
                out.append(c);
            }
        }
        return out.toString();
    }

    /**
     * [Phase R36] R36/AC-R36-01-10 — 길이 상한({@code String.length()} 단위). 상한과 같으면 그대로, 넘으면 자른다.
     * 대리 쌍 가운데서 끊기면 한 글자 덜 남긴다. 잘렸다는 꼬리표는 붙이지 않는다(주소에 없는 글자가 섞이지 않게).
     */
    static String cap(String value) {
        int max = ClientHttpSupport.PATH_MAX_CHARS;
        if (value == null || value.length() <= max) {
            return value;
        }
        return value.substring(0, Character.isHighSurrogate(value.charAt(max - 1)) ? max - 1 : max);
    }

    private static void putIfPresent(Map<String, Object> out, String key, String value) {
        if (value != null) {
            out.put(key, value);
        }
    }
}
