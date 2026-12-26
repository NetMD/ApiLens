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
package com.example.addressprobe;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/**
 * Host-side controller for {@code ControllerAddressWeavingTest}. Lives outside {@code io.apilens.}
 * because that prefix is never instrumented.
 */
@RestController
public class ProbeController {

    @GetMapping("/orders/{id}")
    public String order(@PathVariable("id") String id) {
        return "order";
    }

    @GetMapping({"/orders/{id}/raw", "/veiled/{id}"})
    public String raw(@PathVariable("id") String id, HttpServletRequest request) {
        return request.getClass().getName();
    }

    @GetMapping("/nested/{id}")
    public String nested(@PathVariable("id") String id) {
        return order(id);
    }

    @GetMapping("/broken/{id}")
    public String broken(@PathVariable("id") String id) {
        throw new IllegalStateException("probe");
    }

    @ExceptionHandler(IllegalStateException.class)
    public String failed(IllegalStateException e) {
        return "handled";
    }
}
