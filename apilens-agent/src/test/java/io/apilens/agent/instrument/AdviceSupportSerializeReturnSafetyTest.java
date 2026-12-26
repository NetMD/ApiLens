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

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import net.bytebuddy.ByteBuddy;
import net.bytebuddy.description.modifier.Visibility;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.lang.reflect.Array;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.net.URL;
import java.net.URLClassLoader;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.BiFunction;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * [R11] AC-F-R11-04 + AC-F-R11-06 (D-P0-02 비협상 — verbatim 인용)
 *   본질: agent file truncate side effect P0 회귀 영구 봉인.
 *         (1) mock Resource OutputStream getter 호출 0 hit 검증
 *         (2) 실제 임시 파일 + FileSystemResource → 파일 사이즈 보존 assertion
 *   회귀 가드 grep: 정방향 = 정방향 동사 (keepsZero* / returnsPlaceholder* / preserves*) /
 *                    반대방향 = `assertThrows(IOException` 0 hit + `assertThrows(RuntimeException` 0 hit +
 *                    반대 방향 동사 (throws* / rejects* / denies* / failsOn*) 0 hit
 *   CLAUDE.md 인용: "Agent 자체 장애가 호스트 앱에 영향 0 — 모든 agent 코드는
 *                    try-catch 로 감싸고 실패 시 silent drop"
 *
 * <p>D-P0-02 비협상 의무: CI 에 fs_usage 류 통합 테스트는 무리이므로 단위 테스트 2건으로
 * 회귀 영구 봉인. (1) mock Resource OutputStream getter 호출 0 hit 검증 +
 * (2) 실제 임시 파일 사이즈 보존 assertion. dev-backend.ApiLens EXT-005 lock-in
 * 가드: 정방향 동사 (preserves* / keepsZeroInvocations* / returnsPlaceholder*) 사용,
 * 반대 방향 동사 (throws* / rejects*) 0 hit 의무.
 */
class AdviceSupportSerializeReturnSafetyTest {

    @BeforeEach
    void setup() {
        // [Phase R36] production install() 이 쓰는 변환기를 그대로 받는다(베낀 설정이 갈라지지 않게).
        InstrumentationInstaller.MAPPER = InstrumentationInstaller.payloadMapper();
        InstrumentationInstaller.DEBUG = false;
    }

    @AfterEach
    void teardown() {
        InstrumentationInstaller.MAPPER = null;
    }

    // ─── RT-P0-01: Resource 영역 — Layer 1 / Layer 2 차단 ───────────────────

    /**
     * RT-P0-01 — FileSystemResource 직접 반환 (Layer 1 단독 차단 시나리오).
     * Layer 1 placeholder 반환 → Jackson writeValueAsString 호출 0 → 파일 사이즈 보존.
     *
     * <p>정방향 동사: keepsZeroOutputStreamInvocations* — EXT-005 lock-in 가드.
     */
    @Test
    void keepsZeroOutputStreamInvocationsForFileSystemResourceReturn(@TempDir Path tempDir) throws IOException {
        Path tempFile = tempDir.resolve("video.mp4");
        Files.write(tempFile, new byte[1024]);

        Object fileResource = newFileSystemResource(tempFile);
        String json = AdviceSupport.serializeReturn(fileResource);

        // Layer 1 placeholder 반환 (Jackson writeValueAsString 호출 0)
        assertNotNull(json);
        assertTrue(json.contains("streaming-body-skipped"),
                "Layer 1 must return placeholder for FileSystemResource");
        // 파일 사이즈 보존 — getOutputStream() 호출되었다면 0 byte 가 되었을 것
        assertEquals(1024, Files.size(tempFile),
                "host app file size must be preserved (Layer 1 차단 검증)");
    }

    /**
     * RT-P0-01 보강 — ResponseEntity<FileSystemResource> 시나리오 (Layer 2 차단).
     *
     * <p>정방향 동사: returnsPlaceholderForResponseEntity* — EXT-005 lock-in 가드.
     */
    @Test
    void returnsPlaceholderForResponseEntityWithFileSystemResourceBody(@TempDir Path tempDir) throws IOException {
        Path tempFile = tempDir.resolve("video.mp4");
        Files.write(tempFile, new byte[1024]);

        Object fileResource = newFileSystemResource(tempFile);
        Object responseEntity = newResponseEntity(fileResource);
        String json = AdviceSupport.serializeReturn(responseEntity);

        assertNotNull(json);
        assertTrue(json.contains("streaming-body-skipped"),
                "Layer 2 must replace FileSystemResource body with placeholder");
        assertEquals(1024, Files.size(tempFile),
                "host app file size must be preserved (Layer 2 차단 검증)");
    }

    /**
     * RT-P0-01-정상 — DTO record 직렬화 정상 케이스 (placeholder 안 박힘 회귀 검증).
     *
     * <p>정방향 동사: preservesNormalDtoSerialization* — EXT-005 lock-in 가드.
     */
    @Test
    void preservesNormalDtoSerializationWithoutPlaceholder() {
        Map<String, Object> dto = Map.of("id", 42, "name", "Alice");
        String json = AdviceSupport.serializeReturn(dto);

        assertNotNull(json);
        assertFalse(json.contains("streaming-body-skipped"),
                "normal DTO must serialize without placeholder (회귀 0)");
        assertTrue(json.contains("\"id\":42") || json.contains("\"id\" : 42"));
        assertTrue(json.contains("Alice"));
    }

    // ─── RT-P0-02: 실제 임시 파일 + FileSystemResource — 파일 사이즈 보존 ────

    /**
     * RT-P0-02 — 임시 파일 + FileSystemResource — serializeReturn 후 파일 사이즈 보존.
     *
     * <p>입력값 경계 [EXT-005 부분 적용]: 1024 byte (정상 보존) + 파일 내용 byte 단위 정합.
     * 회귀 검출 가설: P0 BUG 재발 시 파일 사이즈가 0 byte 로 잘림 → assertEquals(1024) 실패.
     *
     * <p>정방향 동사: preservesFileSizeAfterSerializeReturn* — EXT-005 lock-in 가드.
     */
    @Test
    void preservesFileSizeAfterSerializeReturnWithFileSystemResource(@TempDir Path tempDir) throws IOException {
        Path tempFile = tempDir.resolve("video.mp4");
        byte[] payload = new byte[1024];
        for (int i = 0; i < payload.length; i++) {
            payload[i] = (byte) (i % 256);
        }
        Files.write(tempFile, payload);
        long sizeBefore = Files.size(tempFile);
        assertEquals(1024L, sizeBefore, "precondition: file written 1024 bytes");

        Object fileResource = newFileSystemResource(tempFile);
        AdviceSupport.serializeReturn(fileResource);

        long sizeAfter = Files.size(tempFile);
        assertEquals(sizeBefore, sizeAfter,
                "RT-P0-02: host app file size must equal input size after serializeReturn");
        byte[] readBack = Files.readAllBytes(tempFile);
        assertEquals(1024, readBack.length, "byte-level content length preserved");
        for (int i = 0; i < readBack.length; i++) {
            assertEquals(payload[i], readBack[i],
                    "byte-level content equality at index " + i);
        }
    }

    /**
     * RT-P0-02-arg — serializeArgs 의 FileSystemResource 인자 시나리오.
     *
     * <p>정방향 동사: preservesFileSizeAfterSerializeArgs* — EXT-005 lock-in 가드.
     */
    @Test
    void preservesFileSizeAfterSerializeArgsWithFileSystemResource(@TempDir Path tempDir) throws IOException {
        Path tempFile = tempDir.resolve("upload.bin");
        Files.write(tempFile, new byte[1024]);

        Object fileResource = newFileSystemResource(tempFile);
        String json = AdviceSupport.serializeArgs(new Object[]{ fileResource });

        assertNotNull(json);
        assertTrue(json.contains("[skipped:"),
                "serializeArgs must use [skipped:...] placeholder for FileSystemResource");
        assertEquals(1024, Files.size(tempFile),
                "host app file size must be preserved (serializeArgs Layer 1 차단 검증)");
    }

    // ─── [Phase R36] R36/AC-R36-12-2 원문: "agent 가 본문을 만들 때 서블릿 · 파일 · 스트림 객체를 읽지 않는다. 겉 인자로 온
    //     것도, DTO · 목록 · 맵 · 배열 안에 든 것도, 돌려주는 값도 같다" — 결함이 기동마다 갈리므로 파일 크기가 아니라
    //     읽기 부름 수를 센다. 호스트 타입은 java -jar 앱처럼 agent 와 다른 로더에 둔다. ───

    /** 호스트 객체가 놓이는 자리 — 값과 요청 객체를 받아 저장될 본문을 돌려준다. */
    private static final Map<String, BiFunction<Object, Object, String>> SLOTS = new LinkedHashMap<>();

    static {
        SLOTS.put("arg", (v, request) -> args(v));
        SLOTS.put("arg.dto", (v, request) -> args(new Dto("t", v)));
        SLOTS.put("arg.list", (v, request) -> args(List.of(v)));
        SLOTS.put("arg.map", (v, request) -> args(Map.of("file", v)));
        SLOTS.put("arg.array", (v, request) -> args((Object) new Object[]{v}));
        SLOTS.put("arg.dto+request", (v, request) -> args(new Dto("t", v), request));
        SLOTS.put("return", (v, request) -> AdviceSupport.serializeReturn(v));
        SLOTS.put("return.dto", (v, request) -> AdviceSupport.serializeReturn(new Dto("t", v)));
        SLOTS.put("return.list", (v, request) -> AdviceSupport.serializeReturn(List.of(v)));
    }

    private static final String REQUEST = "jakarta.servlet.http.HttpServletRequest";

    /** 부름 수를 세는 대역의 타입 — 앞의 넷은 겉 인자면 통째로 건너뛰고, 나머지는 자리표로 남는다. */
    private static final List<String> COUNTED_TYPES = List.of(
            REQUEST, "jakarta.servlet.http.HttpServletResponse", "jakarta.servlet.http.HttpSession",
            "org.springframework.web.context.request.NativeWebRequest",
            "org.springframework.core.io.WritableResource", "org.springframework.web.multipart.MultipartFile",
            "jakarta.servlet.http.Part", "jakarta.activation.DataSource", "javax.sql.DataSource");

    @Test
    void keepsHostObjectsUnreadWhereverTheySit() throws Exception {
        ClassLoader host = hostLoader();
        Class<?> javaxRequest = new ByteBuddy().makeInterface().name("javax.servlet.ServletRequest")
                .defineMethod("getSession", Object.class, Visibility.PUBLIC).withoutCode()
                .make().load(host).getLoaded();
        Class<?> filtered = host.loadClass(Filtered.class.getName());
        Class<?> dataHandler = host.loadClass("jakarta.activation.DataHandler");

        Map<String, Integer> reads = new TreeMap<>();
        Map<String, String> bodies = new TreeMap<>();
        for (Map.Entry<String, BiFunction<Object, Object, String>> slot : SLOTS.entrySet()) {
            Map<String, Object> doubles = new LinkedHashMap<>();
            AtomicInteger count = new AtomicInteger();
            Object request = counting(host.loadClass(REQUEST), count);
            for (String type : COUNTED_TYPES) {
                doubles.put(type, counting(host.loadClass(type), count));
            }
            doubles.put("javax request", counting(javaxRequest, count));
            doubles.put("anonymous request", filtered.getMethod("anonymous", Object.class).invoke(null, request));
            doubles.put("private request", filtered.getMethod("hidden", Object.class).invoke(null, request));
            doubles.put("stream", new CountingStream(count));
            doubles.put("mail attachment", dataHandler.getConstructor(host.loadClass("jakarta.activation.DataSource"))
                    .newInstance(doubles.get("jakarta.activation.DataSource")));
            for (Map.Entry<String, Object> each : doubles.entrySet()) {
                count.set(0);
                String at = each.getKey() + " @ " + slot.getKey();
                bodies.put(at, String.valueOf(slot.getValue().apply(each.getValue(), request)));
                if (count.get() > 0) {
                    reads.put(at, count.get());
                }
            }
        }

        assertEquals(Map.of(), reads, "호스트 객체를 읽은 부름 수 · 잰 자리 " + bodies.size());
        bodies.forEach((at, body) -> {
            boolean servletArgument = at.endsWith(" @ arg")
                    && (at.contains("equest") || at.contains("HttpServletResponse") || at.contains("HttpSession"));
            assertEquals(!servletArgument, body.contains("skipped"), at + " → " + body);
            assertEquals(at.contains("dto"), body.contains("\"title\":\"t\""), at + " → " + body);
        });
    }

    /** 다른 로더의 진짜 파일 객체가 DTO 안에 들어도 호스트 파일이 그대로다(0.12.0 은 기동에 따라 0바이트가 됐다). */
    @Test
    void preservesFileInsideDtoFromAnotherLoader(@TempDir Path tempDir) throws Exception {
        Path file = Files.write(tempDir.resolve("report.bin"), new byte[1 << 20]);
        Object resource = hostLoader().loadClass("org.springframework.core.io.FileSystemResource")
                .getConstructor(Path.class).newInstance(file);
        String skipped = "\"file\":\"[skipped:org.springframework.core.io.FileSystemResource]\"";
        assertTrue(args(new Dto("t", resource)).contains(skipped));
        assertTrue(AdviceSupport.serializeReturn(new Dto("t", resource)).contains(skipped));
        assertEquals(1 << 20, Files.size(file));
    }

    /** R36/AC-R36-12-3 원문: "그 메서드의 `@RequestBody` 는 들어온 본문으로 남고, 서블릿 객체 자체는 남지 않는다" */
    @Test
    void keepsRequestBodyNextToServletArguments() throws Exception {
        ClassLoader host = hostLoader();
        AtomicInteger count = new AtomicInteger();
        Object request = counting(host.loadClass(REQUEST), count);
        Object response = counting(host.loadClass("jakarta.servlet.http.HttpServletResponse"), count);
        assertEquals("{\"arg2\":{\"title\":\"t\",\"file\":7}}", args(request, response, new Dto("t", 7)));
        assertNull(args(request, response), "서블릿 객체뿐이면 본문이 없다");
        // 파일 쪽 판정이 이름 판정보다 앞 — 뒤로 가면 업로드 파일이 흔적 없이 버려진다.
        assertEquals("{\"arg0\":\"[skipped:" + UploadOfHttpServletRequest.class.getName() + "]\"}",
                args(new UploadOfHttpServletRequest()));
    }

    /** 반복자는 읽으면 소모된다 — 본문을 만든 뒤에도 호스트에게 처음 개수가 남는다. 목록 · 집합은 전처럼 본문에 남는다. */
    @Test
    void leavesIteratorsWholeForTheHost() {
        Map<String, Integer> left = new LinkedHashMap<>();
        for (String slot : List.of("arg", "arg.dto", "return", "return.dto")) {
            Iterator<String> rows = new ArrayList<>(List.of("a", "b", "c")).iterator();
            String body = SLOTS.get(slot).apply(rows, null);
            int n = 0;
            for (; rows.hasNext(); rows.next()) {
                n++;
            }
            left.put(slot + (body.contains("[skipped:") ? " skipped" : " read"), n);
        }
        assertEquals(Map.of("arg skipped", 3, "arg.dto skipped", 3, "return skipped", 3, "return.dto skipped", 3), left);
        assertEquals("{\"arg0\":[\"a\",\"b\"]}", args(List.of("a", "b")));
        assertEquals("{\"arg0\":[\"c\"]}", args(Set.of("c")));
    }

    /** 한 번만 읽히거나 읽으면 저장 · 연결이 깨지는 호스트 타입 → 기록이 끝난 뒤 호스트가 부르는 메서드. */
    private static final Map<String, String> READ_ONCE_TYPES = Map.of(
            "java.nio.file.DirectoryStream", "iterator", "java.sql.Blob", "getBinaryStream",
            "javax.sql.XADataSource", "getXAConnection", "javax.sql.ConnectionPoolDataSource", "getPooledConnection",
            "org.apache.commons.csv.CSVParser", "getRecords", "org.apache.poi.ss.usermodel.Workbook", "getInternalWorkbook",
            "org.apache.poi.ss.usermodel.Sheet", "getWorkbook", "org.apache.poi.ss.usermodel.Row", "getSheet",
            "org.apache.poi.ss.usermodel.Cell", "getSheet");

    /**
     * 기록된 뒤에도 호스트의 첫 읽기가 된다 — 폴더 목록은 실물이고, 나머지는 두 번째 부름에 던지는 대역이라 agent 가 한 번만
     * 읽어도 호스트가 실패한다. POI · commons-csv 는 이름만 같은 대역이다(새 의존성 0).
     */
    @Test
    void leavesReadOnceObjectsUsableForTheHost(@TempDir Path dir) throws Exception {
        Map<String, String> broken = new TreeMap<>();
        for (Map.Entry<String, String> each : READ_ONCE_TYPES.entrySet()) {
            Class<?> type = each.getKey().startsWith("java") ? Class.forName(each.getKey())
                    : new ByteBuddy().makeInterface().name(each.getKey())
                            .defineMethod(each.getValue(), Object.class, Visibility.PUBLIC).withoutCode()
                            .make().load(getClass().getClassLoader()).getLoaded();
            for (Map.Entry<String, BiFunction<Object, Object, String>> slot : SLOTS.entrySet()) {
                Object value = type == DirectoryStream.class ? Files.newDirectoryStream(dir)
                        : counting(type, new AtomicInteger(), 1);
                String body = String.valueOf(slot.getValue().apply(value, null));
                String outcome = body.contains("[skipped:") ? "" : "자리표 없음 ";
                try {
                    type.getMethod(each.getValue()).invoke(value);
                } catch (InvocationTargetException e) {
                    outcome += "호스트가 받은 예외 " + e.getCause();
                }
                if (!outcome.isEmpty()) {
                    broken.put(each.getKey() + " @ " + slot.getKey(), outcome);
                }
            }
        }
        assertEquals(Map.of(), broken, "잰 자리 " + READ_ONCE_TYPES.size() * SLOTS.size());
    }

    private record Dto(String title, Object file) {
    }

    /** 필터가 감싼 요청 두 꼴 — 호스트 로더에서 다시 실린다. 실행 클래스 이름에 서블릿 타입 이름이 없다. */
    public static final class Filtered {
        public static Object anonymous(Object request) {
            return new HttpServletRequestWrapper((HttpServletRequest) request) {
            };
        }

        public static Object hidden(Object request) {
            return new Hidden((HttpServletRequest) request);
        }

        private static final class Hidden extends HttpServletRequestWrapper {
            Hidden(HttpServletRequest request) {
                super(request);
            }
        }
    }

    /** {@code FileInputStream} 처럼 부르면 자원을 여는 getter 를 가진 스트림. */
    private static final class CountingStream extends InputStream {
        private final AtomicInteger count;

        CountingStream(AtomicInteger count) {
            this.count = count;
        }

        public Object getChannel() {
            return count.incrementAndGet();
        }

        @Override
        public int read() {
            return count.incrementAndGet() > 0 ? -1 : 0;
        }
    }

    private static final class UploadOfHttpServletRequest extends ByteArrayInputStream {
        UploadOfHttpServletRequest() {
            super(new byte[0]);
        }
    }

    private static String args(Object... values) {
        return AdviceSupport.serializeArgs(values);
    }

    /** {@code type} 의 대역 — {@code Object} 의 메서드를 뺀 부름을 센다. */
    private static Object counting(Class<?> type, AtomicInteger count) {
        return counting(type, count, Integer.MAX_VALUE);
    }

    /** {@code limit} 번을 넘겨 부르면 던진다 — 한 번만 읽히는 호스트 객체의 대역. */
    private static Object counting(Class<?> type, AtomicInteger count, int limit) {
        return Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[]{type}, (proxy, method, values) -> {
            if (method.getDeclaringClass() == Object.class) {
                return switch (method.getName()) {
                    case "hashCode" -> System.identityHashCode(proxy);
                    case "equals" -> proxy == values[0];
                    default -> "double";
                };
            }
            if (count.incrementAndGet() > limit) {
                throw new IllegalStateException("already read");
            }
            Class<?> result = method.getReturnType();
            return result.isPrimitive() && result != void.class ? Array.get(Array.newInstance(result, 1), 0) : null;
        });
    }

    private static ClassLoader hostLoader() throws ClassNotFoundException {
        List<URL> jars = new ArrayList<>();
        for (String type : List.of("org.springframework.core.io.Resource", "org.springframework.web.multipart.MultipartFile",
                REQUEST, "org.apache.commons.logging.LogFactory", "jakarta.activation.DataSource", Filtered.class.getName())) {
            jars.add(Class.forName(type).getProtectionDomain().getCodeSource().getLocation());
        }
        return new URLClassLoader(jars.toArray(URL[]::new), ClassLoader.getPlatformClassLoader());
    }

    // ─── 헬퍼: Spring Resource / ResponseEntity 생성 (reflection 미사용, direct API) ───

    private static Object newFileSystemResource(Path path) {
        // org.springframework.core.io.FileSystemResource 는 testRuntime 의존성으로 가용.
        // (apilens-agent build.gradle.kts testImplementation = spring-boot-starter-test 포함)
        return new org.springframework.core.io.FileSystemResource(path.toFile());
    }

    private static Object newResponseEntity(Object body) {
        return new org.springframework.http.ResponseEntity<>(body, org.springframework.http.HttpStatus.OK);
    }
}
