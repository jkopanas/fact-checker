import { ChatAnthropic, type ChatAnthropicCallOptions } from "@langchain/anthropic";
import type { BaseMessage } from "@langchain/core/messages";
import type { ChatResult } from "@langchain/core/outputs";
import type { CallbackManagerForLLMRun } from "@langchain/core/callbacks/manager";

/**
 * Wrapper that strips top_p / temperature sentinel values of -1 that LangGraph
 * injects into parallel node executions via Pregel config.
 */
export class SafeChatAnthropic extends ChatAnthropic {
  override async _generate(
    messages: BaseMessage[],
    options: Partial<ChatAnthropicCallOptions>,
    runManager?: CallbackManagerForLLMRun
  ): Promise<ChatResult> {
    // LangGraph uses -1 as "not set" sentinel — Anthropic API rejects it
    if ((this as unknown as { topP?: number }).topP === -1) {
      (this as unknown as { topP?: number }).topP = undefined;
    }
    if ((this as unknown as { temperature?: number }).temperature === -1) {
      (this as unknown as { temperature?: number }).temperature = undefined;
    }
    return super._generate(messages, options, runManager);
  }
}
