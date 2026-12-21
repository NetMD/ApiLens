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

import com.fasterxml.jackson.databind.ObjectMapper;
import io.apilens.common.MaskResult;
import io.apilens.common.MaskingEngine;
import io.apilens.common.RegexTimeoutException;
import io.apilens.server.masking.dto.PreviewRequest;
import io.apilens.server.masking.dto.PreviewResponse;
import io.apilens.server.support.TestMappers;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.MockedConstruction;
import org.mockito.Mockito;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.sqlite.SQLiteDataSource;

import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * [Phase R35] 프리뷰 응답의 수 칸 — maskedCount · ruleHits · maskedSpans (설계 DD-R35-06 · DD-R35-08 · 서버 조각 S-1~S-11).
 *
 * <p>AC 원문 인용(EXT-005): R35/AC-R35-10-5 「룰을 잇는 열쇠는 ruleId」 · R35/AC-R35-10-9 「maskedCount = ruleHits 합」
 * (열림 — 기본값 「합계 = 룰별 합」) · R35/AC-R35-10-15 「둘째 호출이 시간 한도로 던지면 400 이 아니라 수만 null」 ·
 * R35/AC-R35-10-16 「새 칸에 원문 값 0」. 엔진을 흉내 내는 시험은 mockConstruction 으로 결정적이다(잠자기 0).
 */
class MaskingPreviewCountsTest {

    @TempDir
    Path tempDir;
    private JdbcTemplate jdbc;
    private MaskingRuleRepository repository;
    private ObjectMapper mapper;
    private MaskingPreviewService previewService;

    @BeforeEach
    void setup() {
        SQLiteDataSource ds = new SQLiteDataSource();
        ds.setUrl("jdbc:sqlite:" + tempDir.resolve("apilens-preview-counts.db").toAbsolutePath());
        Flyway.configure().dataSource(ds).locations("classpath:db/migration").load().migrate();
        this.jdbc = new JdbcTemplate(ds);
        this.mapper = TestMappers.forMasking();
        this.repository = new MaskingRuleRepository(jdbc);
        this.previewService = new MaskingPreviewService(repository, mapper);
    }

    private static Map<Long, Integer> hitsById(PreviewResponse r) {
        return r.ruleHits().stream().collect(Collectors.toMap(PreviewResponse.RuleHit::ruleId,
                PreviewResponse.RuleHit::count, (a, b) -> a, java.util.LinkedHashMap::new));
    }

    private static void assertCountsUnknown(PreviewResponse r) {
        assertNull(r.maskedCount(), "모름 = null");
        assertNull(r.ruleHits(), "모름 = null");
        assertNull(r.maskedSpans(), "모름 = null");
    }

    /** 첫 호출은 글자를 돌려주고 둘째 호출만 바꿔 끼운 흉내 엔진으로 프리뷰를 돌린다. */
    private PreviewResponse previewWithSecondCall(Supplier<MaskResult> second) {
        try (MockedConstruction<MaskingEngine> mocked = Mockito.mockConstruction(MaskingEngine.class, (mock, ctx) -> {
            Mockito.when(mock.mask(Mockito.any(), Mockito.any())).thenReturn("MASKED-BY-FIRST-CALL");
            Mockito.when(mock.maskWithCounts(Mockito.any(), Mockito.any())).thenAnswer(inv -> second.get());
        })) {
            PreviewResponse r = previewService.preview(new PreviewRequest("{\"note\":\"x\"}", null, null));
            assertFalse(mocked.constructed().isEmpty(), "전제: 가로챈 엔진이 실제로 만들어졌다");
            return r;
        }
    }

    // ─── 수 옮김 (S-9) ───────────────────────────────────────────────────

    @Test
    void maskedCountEqualsSumOfRuleHits() {
        PreviewResponse r = previewService.preview(new PreviewRequest(null, null, null));
        assertEquals(Map.of(1L, 1, 2L, 1, 3L, 1, 4L, 1), hitsById(r), "기본 샘플 · 기본 룰 넷 각 1");
        assertEquals(List.of(1L, 2L, 3L, 4L), r.ruleHits().stream().map(PreviewResponse.RuleHit::ruleId).toList());
        assertEquals(4, r.maskedCount());
        assertEquals(r.ruleHits().stream().mapToInt(PreviewResponse.RuleHit::count).sum(), r.maskedCount());
        // 강조 자리(서버 조각 §4 자리 예 · 손 셈): 값 통째 · 따옴표 포함
        assertEquals(List.of(new PreviewResponse.MaskedSpan(7, 23), new PreviewResponse.MaskedSpan(37, 58),
                new PreviewResponse.MaskedSpan(70, 75), new PreviewResponse.MaskedSpan(84, 89)), r.maskedSpans());
    }

    @Test
    void ruleHitsKeyedByRuleIdNotName() {
        long first = repository.insert("dup", "regex", "hunter", "full", true);
        long second = repository.insert("dup", "regex", "zzz", "full", true);
        PreviewResponse r = previewService.preview(new PreviewRequest("{\"a\":\"hunter zzz zzz\"}", null, null));
        Map<Long, Integer> hits = hitsById(r);
        assertEquals(1, hits.get(first), "이름이 같아도 ruleId 로 따로 센다");
        assertEquals(2, hits.get(second));
        assertEquals(3, r.maskedCount());
    }

    @Test
    void enabledRuleWithNoHitCarriesZero() {
        PreviewResponse r = previewService.preview(new PreviewRequest("{\"note\":\"no pii\"}", null, null));
        assertEquals(Map.of(1L, 0, 2L, 0, 3L, 0, 4L, 0), hitsById(r), "켜진 룰은 0 도 싣는다");
        assertEquals(0, r.maskedCount());
    }

    @Test
    void disabledRuleAbsentFromRuleHits() {
        PreviewResponse r = previewService.preview(new PreviewRequest(null, null,
                List.of(new PreviewRequest.RuleState(2L, false))));
        assertEquals(List.of(1L, 3L, 4L), r.ruleHits().stream().map(PreviewResponse.RuleHit::ruleId).toList(),
                "화면에서 끈 룰(저장 전)은 싣지 않는다");
        assertEquals(3, r.maskedCount());
    }

    @Test
    void allDisabledGivesZeroTotalEmptyHits() {
        PreviewResponse r = previewService.preview(new PreviewRequest(null, null, List.of(
                new PreviewRequest.RuleState(1L, false), new PreviewRequest.RuleState(2L, false),
                new PreviewRequest.RuleState(3L, false), new PreviewRequest.RuleState(4L, false))));
        assertEquals(List.of(), r.ruleHits());
        assertEquals(0, r.maskedCount());
    }

    @Test
    void singleEnabledRuleGivesOneHitEntry() {
        PreviewResponse r = previewService.preview(new PreviewRequest(null, null, List.of(
                new PreviewRequest.RuleState(1L, false), new PreviewRequest.RuleState(2L, false),
                new PreviewRequest.RuleState(4L, false))));
        assertEquals(List.of(new PreviewResponse.RuleHit(3L, 1)), r.ruleHits());
        assertEquals(1, r.maskedCount());
    }

    /** AC-R35-10-21 — 같은 본문도 유형에 따라 수가 다르다(이름 룰은 JSON 길에서만 걸린다). */
    @Test
    void sameBodyDiffersByContentType() {
        String body = "{\"password\":\"hunter2\"}";
        PreviewResponse asJson = previewService.preview(new PreviewRequest(body, "application/json", null));
        PreviewResponse asText = previewService.preview(new PreviewRequest(body, "text/plain", null));
        assertEquals(1, asJson.maskedCount());
        assertEquals(0, asText.maskedCount());
        assertNotEquals(asJson.masked(), asText.masked());
        assertEquals(List.of(new PreviewResponse.MaskedSpan(12, 17)), asJson.maskedSpans());
        assertNull(asText.maskedSpans(), "JSON 이 아니면 강조만 null · 수는 남는다");
    }

    @Test
    void newFieldsCarryNoRawValues() throws Exception {
        PreviewResponse r = previewService.preview(new PreviewRequest(null, null, null));
        String newFields = TestMappers.forServices().writeValueAsString(
                Map.of("maskedCount", r.maskedCount(), "ruleHits", r.ruleHits(),
                        "maskedSpans", r.maskedSpans() == null ? List.of() : r.maskedSpans()));
        for (String raw : List.of("880101", "1234-5678", "hunter2", "eyJhbGc", "password", "token")) {
            assertFalse(newFields.contains(raw), "새 칸에 원문 값 · 키 이름 0 — " + raw + " in " + newFields);
        }
    }

    // ─── 둘째 호출 실패 · 어긋남 (S-7 · S-8) ──────────────────────────────

    @Test
    void secondCallTimeoutKeeps200WithNullCounts() {
        PreviewResponse r = previewWithSecondCall(() -> {
            throw RegexTimeoutException.INSTANCE;
        });
        assertEquals("MASKED-BY-FIRST-CALL", r.masked(), "글자는 첫 호출 결과 그대로");
        assertCountsUnknown(r);
    }

    @Test
    void secondCallRuntimeExceptionKeeps200WithNullCounts() {
        PreviewResponse r = previewWithSecondCall(() -> {
            throw new IllegalStateException("boom");
        });
        assertEquals("MASKED-BY-FIRST-CALL", r.masked());
        assertCountsUnknown(r);
    }

    /** 한계(설계 정정 DVC-R35-07): Error 는 잡지 않는다 — 첫 호출과 같은 500 꼴. */
    @Test
    void secondCallErrorPropagates() {
        assertThrows(LinkageError.class, () -> previewWithSecondCall(() -> {
            throw new LinkageError("boom");
        }));
    }

    @Test
    void mismatchNullsCountsAndSpans() {
        PreviewResponse differentText = previewWithSecondCall(
                () -> new MaskResult("OTHER-TEXT", new int[4], List.of()));
        assertCountsUnknown(differentText);
        PreviewResponse wrongLength = previewWithSecondCall(
                () -> new MaskResult("MASKED-BY-FIRST-CALL", new int[3], List.of()));
        assertCountsUnknown(wrongLength);
    }

    /** 진입 게이트 ③ — 모름(null) 칸은 응답 본문에 키가 남고 값이 null 이다(컨트롤러 → 기본 변환기). */
    @Test
    void unknownCountsKeepKeysWithNullInResponseBody() throws Exception {
        MaskingEngineHolder holder = new MaskingEngineHolder(repository, mapper);
        holder.reload();
        MockMvc mockMvc = MockMvcBuilders.standaloneSetup(
                new MaskingRuleController(new MaskingRuleService(repository, holder), previewService)).build();
        try (MockedConstruction<MaskingEngine> mocked = Mockito.mockConstruction(MaskingEngine.class, (mock, ctx) -> {
            Mockito.when(mock.mask(Mockito.any(), Mockito.any())).thenReturn("M");
            Mockito.when(mock.maskWithCounts(Mockito.any(), Mockito.any())).thenThrow(RegexTimeoutException.INSTANCE);
        })) {
            String body = mockMvc.perform(post("/v1/masking-rules/preview")
                            .contentType("application/json").content("{\"sample\":\"{}\"}"))
                    .andExpect(status().isOk())
                    .andReturn().getResponse().getContentAsString();
            assertFalse(mocked.constructed().isEmpty(), "전제: 프리뷰 엔진은 가로챈 것");
            for (String key : List.of("maskedCount", "ruleHits", "maskedSpans")) {
                assertTrue(body.contains("\"" + key + "\":null"), "키가 남고 값이 null — " + key + " in " + body);
            }
        }
    }

    /** CX-1 = SEC-R35-05 — 긴 키 × 많은 값 표본도 200 · 수는 남고 강조만 null(「null = 강조 끔」 갈래). */
    @Test
    void longPathSampleKeepsCountsWithNullSpans() {
        StringBuilder sb = new StringBuilder("{\"").append("~".repeat(32_700)).append("\":[");
        for (int i = 0; i < 3_282; i++) {
            sb.append(i == 0 ? "" : ",").append("{\"pwd\":1}");
        }
        String body = sb.append("]}").toString();
        PreviewResponse r = previewService.preview(new PreviewRequest(body, "application/json", null));
        assertEquals(3_282, hitsById(r).get(3L), "기본 룰 password(id 3) 가 값마다 1");
        assertEquals(3_282, r.maskedCount());
        assertNull(r.maskedSpans(), "강조만 끈다");
    }
}
