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

import io.apilens.server.masking.dto.MaskingRuleDto;
import io.apilens.server.masking.dto.PreviewRequest;
import io.apilens.server.support.TestMappers;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.jdbc.core.JdbcTemplate;
import org.sqlite.SQLiteDataSource;

import java.nio.file.Path;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * [Phase R35] R35/AC-R35-10-2 — 같은 룰 집합 · 같은 본문이면 프리뷰 masked = 저장 길 masked (룰 차례 축 · 설계 DD-R35-07 ·
 * OQ-R35-13 · 열림 — DQ-R35-1 기본값 (가)).
 *
 * <p>기본 룰을 큰 번호(rule_id = 100)로, 사용자 룰을 rule_id = 5 로 넣어 「행 번호 차례」와 「기본 룰 먼저 차례」가 갈리게
 * 한다 — 그렇게 하지 않으면 두 차례가 우연히 같아 정렬 절이 없어도 초록이다.
 */
class MaskingRuleOrderTest {

    @TempDir
    Path tempDir;

    @Test
    void previewAndSavePathBuildSameRuleOrder() {
        SQLiteDataSource ds = new SQLiteDataSource();
        ds.setUrl("jdbc:sqlite:" + tempDir.resolve("apilens-rule-order.db").toAbsolutePath());
        Flyway.configure().dataSource(ds).locations("classpath:db/migration").load().migrate();
        JdbcTemplate jdbc = new JdbcTemplate(ds);
        String insert = "INSERT INTO masking_rules (rule_id, name, rule_type, pattern, mask_strategy, enabled, is_default,"
                + " created_at, updated_at) VALUES (?, ?, 'regex', ?, ?, 1, ?, 0, 0)";
        jdbc.update(insert, 5L, "user-stars", "\\*+", "length_only", 0);
        jdbc.update(insert, 100L, "default-abc", "abc", "full", 1);

        MaskingRuleRepository repository = new MaskingRuleRepository(jdbc);
        List<Long> previewOrder = repository.findAll().stream().map(MaskingRuleDto::ruleId).toList();
        assertTrue(previewOrder.indexOf(100L) < previewOrder.indexOf(5L), "전제: findAll 이 100 을 5 보다 앞에 둔다 " + previewOrder);

        var mapper = TestMappers.forMasking();
        MaskingEngineHolder holder = new MaskingEngineHolder(repository, mapper);
        holder.reload();
        MaskingPreviewService previewService = new MaskingPreviewService(repository, mapper);

        String body = "{\"v\":\"abc\"}";
        String savePath = holder.current().mask(body, "application/json");
        String preview = previewService.preview(new PreviewRequest(body, "application/json", null)).masked();
        // 전제 단언: 두 룰의 차례에 따라 결과가 실제로 갈리는 본문인가(기본 먼저 = [len=3] · 사용자 먼저 = ***).
        assertNotEquals("{\"v\":\"***\"}", preview, "전제: 기본 룰 먼저면 별표가 다시 가려진다");
        assertEquals(preview, savePath, "프리뷰가 저장 길을 미리 보여 준다 — 룰 차례가 같다");
    }
}
