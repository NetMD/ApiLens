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
package io.apilens.server.migration;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.jdbc.core.JdbcTemplate;
import org.sqlite.SQLiteDataSource;

import javax.sql.DataSource;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * [Phase R19] V4 Flyway migration test — {@code services.agent_version}.
 *
 * <p>D-1 / D-2 사용자 명시 비협상 결정 검증. CLAUDE.md '데이터 모델' 인용.
 *
 * <p><b>★ V2 회귀 가드에 대한 예외 명문(3면 봉인 중 한 면)</b>:
 * {@code V2__services_and_setup.sql:8} 의 가드 원문은 "services 에 trace_count / health_status
 * 컬럼 추가 절대 금지 (응답 시점 aggregation)" 이며 지금도 유효하다. 이번에 더한
 * {@code agent_version} 은 <b>집계로는 만들 수 없는 정체성 메타</b>이고 같은 테이블의
 * {@code source} 컬럼과 성격이 같다 — 집계 결과 컬럼은 이번에도 0개다.
 * ⚠️ V2 파일 자체는 <b>주석 한 글자도 고치지 않았다</b>. Flyway 는 파일 전체 내용의 체크섬을 쓰므로
 * 주석만 바꿔도 기존 운영 DB 가 부팅에 실패한다. 예외 명문의 단일 거주지는 V4 헤더이고
 * 이 javadoc 은 그것을 테스트 쪽에 다시 적어 둔 것이다.
 *
 * <p>검증 분기:
 * <ul>
 *   <li>V4 적용 후 {@code PRAGMA table_info(services)} 에 {@code agent_version} 이 있다</li>
 *   <li>V4 <b>적용 전</b>에 넣은 행이 적용 후에도 살아 있고 {@code agent_version IS NULL} 이다
 *       (= v0.5.0 collector 로 바꾼 뒤 아직 재시작하지 않았다는 뜻 — 유일한 해석)</li>
 *   <li>V1~V3 체크섬이 깨지지 않았다(= 두 단계 migrate 가 성공한다는 사실 자체가 증명)</li>
 *   <li>{@code services} 에 이번에 추가된 컬럼은 정확히 1개다(집계 결과 컬럼 0)</li>
 * </ul>
 */
class V4MigrationTest {

    /** V2 시점의 services 컬럼 4개 + V4 의 agent_version 1개 = 5개. */
    private static final List<String> EXPECTED_SERVICES_COLUMNS =
            List.of("service_name", "registered_at", "last_seen_at", "source", "agent_version");

    @TempDir
    Path tempDir;
    private Path dbFile;
    private DataSource dataSource;
    private JdbcTemplate jdbc;

    @BeforeEach
    void setupSchema() throws Exception {
        dbFile = Files.createTempFile(tempDir, "apilens-v4-test-", ".db");
        Files.deleteIfExists(dbFile);

        SQLiteDataSource ds = new SQLiteDataSource();
        ds.setUrl("jdbc:sqlite:" + dbFile.toAbsolutePath());
        this.dataSource = ds;
        this.jdbc = new JdbcTemplate(ds);
    }

    @AfterEach
    void cleanup() throws Exception {
        if (dbFile != null) {
            Files.deleteIfExists(dbFile);
        }
    }

    private void migrateTo(String version) {
        Flyway.configure()
                .dataSource(dataSource)
                .locations("classpath:db/migration")
                .target(MigrationVersion.fromVersion(version))
                .load()
                .migrate();
    }

    private void migrateAll() {
        Flyway.configure()
                .dataSource(dataSource)
                .locations("classpath:db/migration")
                .load()
                .migrate();
    }

    @Test
    void addsAgentVersionColumnToServices() {
        migrateAll();

        List<String> columns = jdbc.queryForList(
                "SELECT name FROM pragma_table_info('services')", String.class);
        assertTrue(columns.contains("agent_version"),
                "services must expose agent_version after V4 (actual: " + columns + ")");
    }

    @Test
    void keepsExistingRowsWithNullAgentVersionAfterMigration() {
        // V3 까지만 올린 상태 = agent_version 컬럼이 아직 없는 기존 운영 DB.
        migrateTo("3");
        jdbc.update("INSERT INTO services (service_name, registered_at, last_seen_at, source) "
                + "VALUES (?, ?, ?, 'auto')", "legacy-api", 1_000L, 2_000L);

        // V4 적용.
        migrateAll();

        // 행이 살아 있고, 새 컬럼은 NULL 이며, 기존 값은 그대로다.
        assertEquals(1, count("SELECT COUNT(*) FROM services WHERE service_name = 'legacy-api'"));
        assertNull(jdbc.queryForObject(
                        "SELECT agent_version FROM services WHERE service_name = 'legacy-api'", String.class),
                "pre-V4 rows must have a NULL agent_version (agent not restarted yet)");
        assertEquals(1_000L, jdbc.queryForObject(
                "SELECT registered_at FROM services WHERE service_name = 'legacy-api'", Long.class));
        assertEquals("auto", jdbc.queryForObject(
                "SELECT source FROM services WHERE service_name = 'legacy-api'", String.class));
    }

    @Test
    void addsExactlyOneColumnAndNoAggregateColumns() {
        migrateAll();

        List<String> columns = jdbc.queryForList(
                "SELECT name FROM pragma_table_info('services')", String.class);
        assertEquals(EXPECTED_SERVICES_COLUMNS.size(), columns.size(),
                "services must gain exactly one column in R19 (actual: " + columns + ")");
        assertTrue(columns.containsAll(EXPECTED_SERVICES_COLUMNS),
                "services columns must be exactly " + EXPECTED_SERVICES_COLUMNS + " (actual: " + columns + ")");
        // V2:8 회귀 가드 — 집계 결과 컬럼은 이번에도 0개다.
        assertTrue(!columns.contains("trace_count") && !columns.contains("health_status"),
                "aggregate columns must never be added to services (V2 guard)");
    }

    /** [Phase R36] R36/AC-R36-02-1 — V8 은 열 둘을 더할 뿐이다: 옛 요약 행의 옛 열은 그대로, 새 두 열은 값 없음. */
    @Test
    void keepsExistingTraceRowsWithNullRootColumnsAfterV8() {
        migrateTo("7");
        jdbc.update("INSERT INTO traces (trace_id, root_operation, service_name, start_time, duration_ms, "
                + "status, span_count, service_count, has_error, received_at) "
                + "VALUES ('t-old', 'com.acme.A#b', 'svc', 1000, 7, 'ERROR', 3, 1, 1, 2000)");
        Map<String, Object> before = jdbc.queryForMap("SELECT * FROM traces WHERE trace_id = 't-old'");

        migrateAll();

        Map<String, Object> after = new LinkedHashMap<>(jdbc.queryForMap("SELECT * FROM traces WHERE trace_id = 't-old'"));
        assertTrue(after.containsKey("root_address") && after.containsKey("root_kind"), "V8 adds both root columns");
        assertNull(after.remove("root_address"), "pre-V8 rows have no address");
        assertNull(after.remove("root_kind"), "pre-V8 rows have no kind");
        assertEquals(before, after, "V8 must not touch any pre-existing column of an old row");
    }

    @Test
    void recordsAllAppliedMigrations() {
        migrateAll();

        // V1~V8 이 모두 적용됐다는 것 자체가 "기존 파일 내용 무변경(체크섬 유지)" 의 증명이다.
        // [Phase R20] R20/AC-03-4 — V5(service_instrument_configs) 추가로 4 → 5. V1~V4 파일은
        //   주석 한 글자도 무수정(불변식 7) — migrate 성공 자체가 체크섬 보존의 증명.
        // [Phase R25] AC-25-08-1 — R25 가 V6(payload_bodies) · V7(sql_statements) 을 더해 5 → 7.
        //   V1~V5 파일은 이번에도 주석 한 글자까지 무수정이다. 단언의 뜻은 안 바꿨다.
        //   ★메서드 이름에서 숫자를 뺐다(recordsFourAppliedMigrations → recordsAllAppliedMigrations):
        //   이름에 숫자를 넣은 것이 두 세대(4→5→7) 낡음의 원인이라, 빼면 다음에 또 낡지 않는다.
        // [Phase R36] R36/AC-R36-02-3 — V8(요약 표에 열 둘) 추가로 7 → 8. V1~V7 파일은 무수정.
        Integer applied = jdbc.queryForObject(
                "SELECT COUNT(*) FROM flyway_schema_history WHERE success = 1 AND version IS NOT NULL",
                Integer.class);
        assertNotNull(applied);
        assertEquals(8, applied.intValue(), "V1~V8 must all apply cleanly");
    }

    private int count(String sql) {
        Integer value = jdbc.queryForObject(sql, Integer.class);
        assertNotNull(value);
        return value;
    }
}
