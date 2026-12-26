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

import com.fasterxml.jackson.core.JsonGenerator;
import com.fasterxml.jackson.databind.BeanDescription;
import com.fasterxml.jackson.databind.JavaType;
import com.fasterxml.jackson.databind.JsonSerializer;
import com.fasterxml.jackson.databind.SerializationConfig;
import com.fasterxml.jackson.databind.SerializerProvider;
import com.fasterxml.jackson.databind.module.SimpleModule;
import com.fasterxml.jackson.databind.ser.Serializers;

import java.io.IOException;
import java.util.Set;

/**
 * Host types that must never be read while a body is being built, however deep they sit in an
 * argument or return value: reading them can truncate a file, drain a stream or an upload, leak
 * a pooled connection, break a workbook's save, or create a session. They are written as
 * {@code "[skipped:type]"} instead.
 *
 * <p>Types are recognised by the names of their ancestors, never by loading the type: in an
 * executable jar the agent's class loader cannot see the host's Spring or servlet classes.
 * Package-private — {@link #module()} returns a type that the shadow jar relocates.
 */
final class UnsafeTypes {

    enum Kind { NONE, SERVLET, HOST_IO }

    // [Phase R36] R36/AC-R36-12-2 — 두 이름 목록. 사용자 명시 비협상 결정(UQ-R36-7 「이번에 고침」).
    //   CLAUDE.md '아키텍처 핵심 원칙'(Agent 자체 장애가 호스트 앱에 영향 0) 인용.
    //   한계: 조상에 이 이름이 없는 감싼 객체(자체 위임 객체)는 못 거른다 — 틀리는 방향은 지금처럼 읽는 쪽이다.
    /** 서블릿 객체 — getter 가 세션을 만들고 응답을 연다. 겉 인자로 오면 본문에서 통째로 뺀다. */
    private static final Set<String> SERVLET = Set.of(
            "jakarta.servlet.ServletRequest", "jakarta.servlet.ServletResponse", "jakarta.servlet.http.HttpSession",
            "javax.servlet.ServletRequest", "javax.servlet.ServletResponse", "javax.servlet.http.HttpSession",
            "org.springframework.web.context.request.RequestAttributes");

    /**
     * 파일 · 업로드 · 스트림 · DB 연결 공급자(getter 가 파일을 비우거나 자원을 연다)와, 읽으면 소모되거나 망가지는 것
     * ({@code Iterator} 와 그 하위 · 폴더 목록 · {@code Blob} · CSV 파서 · 엑셀 문서).
     * {@code Iterable} · {@code Collection} 은 넣지 않는다 — 목록 · 집합은 본문이다.
     */
    private static final Set<String> HOST_IO = Set.of(
            "org.springframework.core.io.InputStreamSource", "org.springframework.core.io.support.ResourceRegion",
            "org.springframework.web.multipart.MultipartFile",
            "org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody",
            "jakarta.servlet.http.Part", "javax.servlet.http.Part", "java.io.InputStream", "java.io.OutputStream",
            "java.io.Reader", "java.io.Writer", "java.nio.channels.Channel",
            // 메일 · SOAP 첨부 — getOutputStream() 이 파일을 새로 여는 꼴이 Spring 의 Resource 와 같다.
            "jakarta.activation.DataSource", "jakarta.activation.DataHandler",
            "javax.activation.DataSource", "javax.activation.DataHandler",
            // DB 연결 공급자 — getConnection() 으로 연 연결을 아무도 돌려주지 않아 몇 번이면 호스트가 연결을 못 받는다.
            //   위 타입 하나로 DataSource · XADataSource · ConnectionPoolDataSource 를 함께 거른다.
            "javax.sql.CommonDataSource",
            // [Phase R36] R36/AC-R36-12-2 — 사용자 명시 결정(2026-12-27 「이번에 함께 고쳐」). 한 번만 읽히는 폴더 목록 ·
            //   CSV 파서 · 스트림 Blob 은 호스트가 다시 못 읽고, 엑셀 .xls 통합 문서는 getter 가 안쪽 상태를 바꿔 저장이 실패한다.
            //   시트 · 행 · 칸도 넣는다 — 통합 문서만 막으면 스트리밍 .xlsx(SXSSF)의 시트 getter 가 쓰기를 닫아 저장이 실패한다.
            //   AutoCloseable 한 이름으로 묶지 않는다 — 닫기가 있는 보통 DTO 의 본문까지 사라진다.
            "java.nio.file.DirectoryStream", "java.sql.Blob",
            "org.apache.commons.csv.CSVParser", "org.apache.poi.ss.usermodel.Workbook",
            "org.apache.poi.ss.usermodel.Sheet", "org.apache.poi.ss.usermodel.Row", "org.apache.poi.ss.usermodel.Cell",
            "java.util.Iterator");

    /** 클래스마다 한 번만 판정한다. 클래스가 내려가면 함께 사라진다. */
    private static final ClassValue<Kind> KINDS = new ClassValue<>() {
        @Override
        protected Kind computeValue(Class<?> type) {
            return find(type);
        }
    };

    private static final JsonSerializer<Object> SKIPPED = new JsonSerializer<>() {
        @Override
        public void serialize(Object value, JsonGenerator out, SerializerProvider provider) throws IOException {
            out.writeString("[skipped:" + value.getClass().getName() + "]");
        }
    };

    private UnsafeTypes() {
    }

    /** Never throws; a type that cannot be examined counts as {@link Kind#NONE}. */
    static Kind kindOf(Class<?> type) {
        try {
            return KINDS.get(type);
        } catch (Throwable t) {
            return Kind.NONE;
        }
    }

    /** 상위 클래스와 인터페이스를 이름으로만 훑는다 — 클래스를 새로 싣지 않는다. */
    private static Kind find(Class<?> type) {
        for (Class<?> c = type; c != null; c = c.getSuperclass()) {
            if (HOST_IO.contains(c.getName())) {
                return Kind.HOST_IO;
            }
            if (SERVLET.contains(c.getName())) {
                return Kind.SERVLET;
            }
            for (Class<?> i : c.getInterfaces()) {
                Kind kind = find(i);
                if (kind != Kind.NONE) {
                    return kind;
                }
            }
        }
        return Kind.NONE;
    }

    /** Makes a mapper write the types above as a placeholder at any depth, without calling them. */
    static SimpleModule module() {
        return new SimpleModule("apilens-unsafe-types") {
            @Override
            public void setupModule(SetupContext context) {
                super.setupModule(context);
                context.addSerializers(new Serializers.Base() {
                    @Override
                    public JsonSerializer<?> findSerializer(SerializationConfig config, JavaType type, BeanDescription bean) {
                        return kindOf(type.getRawClass()) == Kind.NONE ? null : SKIPPED;
                    }
                });
            }
        };
    }
}
