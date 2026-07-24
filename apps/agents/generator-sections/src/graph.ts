import { AIMessage, HumanMessage, SystemMessage, ToolMessage } from "@langchain/core/messages";
import { END, MessagesValue, START, StateGraph, StateSchema } from "@langchain/langgraph";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { z } from "zod";
import { makeModel } from "./config";
import { REPORT_PROMPT, SYSTEM_PROMPT } from "./prompt";
import { assembleReport, narrativeSchema, type ComposeReport } from "./report";
import { composeSmart, type SmartComposeResult } from "./tool";

const AgentState = new StateSchema({
  messages: MessagesValue,
  result: z.custom<ComposeReport | null>().default(null),
});
type State = typeof AgentState.State;

/** The last result of the named tool in the conversation — the authoritative run when the
 * agent retried a hint, null when that tool never ran. */
function lastToolResult<T>(messages: State["messages"], name: string): T | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i];
    if (message instanceof ToolMessage && message.name === name) {
      try {
        return JSON.parse(typeof message.content === "string" ? message.content : "") as T;
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** The ReAct loop plus a structured tail: agent ⇄ tools, then respond distills the
 * conversation into the ComposeReport (LLM narrative + code-merged authoritative fields). */
export function buildGraph() {
  const model = makeModel().bindTools([composeSmart]);

  const agent = async (state: State) => ({
    messages: [await model.invoke([new SystemMessage(SYSTEM_PROMPT), ...state.messages])],
  });

  const route = (state: State) => {
    const last = state.messages.at(-1);
    return last instanceof AIMessage && (last.tool_calls?.length ?? 0) > 0 ? "tools" : "respond";
  };

  const respond = async (state: State) => {
    const narrative = await makeModel()
      .withStructuredOutput(narrativeSchema)
      // The trailing HumanMessage is required: the conversation ends with the agent's own
      // AIMessage, and Anthropic rejects structured calls that end on an assistant turn.
      .invoke([
        new SystemMessage(REPORT_PROMPT),
        ...state.messages,
        new HumanMessage("Produce the structured report for the run above now."),
      ]);
    return {
      result: assembleReport(narrative, lastToolResult<SmartComposeResult>(state.messages, "compose_smart")),
    };
  };

  return new StateGraph(AgentState)
    .addNode("agent", agent)
    .addNode("tools", new ToolNode([composeSmart]))
    .addNode("respond", respond)
    .addEdge(START, "agent")
    .addConditionalEdges("agent", route, ["tools", "respond"])
    .addEdge("tools", "agent")
    .addEdge("respond", END)
    .compile();
}
