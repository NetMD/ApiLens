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
import io.apilens.agent.instrument.context.TraceContext;
import net.bytebuddy.asm.Advice;
import net.bytebuddy.implementation.bytecode.assign.Assigner;

/**
 * Wraps every public instance method on a class annotated with
 * {@code @RestController} or {@code @Controller}. Produces the root SERVER span.
 *
 * <p>Note: helper methods on the advice class itself (private/package-private
 * statics) can fail to be inlined cleanly by ByteBuddy in some scenarios — keep
 * the advice body simple and call only into AdviceSupport, which is a normal
 * class loaded via the system classloader.
 */
public class ControllerAdvice {

    // [Phase R36] R36/AC-R36-01-13 — 두 본문은 도우미 부름 한 줄뿐이다. 옛 본문(조기 단락 · 디버그 줄 · 상태 코드
    //   읽기 · 본문 만들기)은 AdviceSupport.enterServer / exitServer 로 옮겼다.
    @Advice.OnMethodEnter(suppress = Throwable.class)
    public static TraceContext.Frame enter(
            @Advice.Origin("#t") String typeName,
            @Advice.Origin("#m") String methodName,
            @Advice.This(optional = true) Object self) {
        return AdviceSupport.enterServer(typeName, methodName, self);
    }

    @Advice.OnMethodExit(suppress = Throwable.class, onThrowable = Throwable.class)
    public static void exit(@Advice.Enter TraceContext.Frame frame,
                            @Advice.AllArguments Object[] args,
                            @Advice.Return(typing = Assigner.Typing.DYNAMIC) Object returnValue,
                            @Advice.Thrown Throwable thrown,
                            @Advice.Origin("#t") String typeName,
                            @Advice.Origin("#m") String methodName) {
        AdviceSupport.exitServer(frame, args, returnValue, thrown, typeName, methodName);
    }
}
