
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { streamText, convertToModelMessages } from "ai";
import {
  answersToolApproval,
  readChatRequest,
  toolApprovalSecret,
} from "../chat-request";
import { isAllowedRequestContext } from "../request-context";

export const maxDuration = 30;

export async function POST(req: Request) {
  if (!isAllowedRequestContext(req)) {
    return Response.json(
      { error: "Cross-origin requests are not allowed." },
      { status: 403 },
    );
  }

  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return Response.json(
      { error: "GEMINI_API_KEY is missing from .env.local" },
      { status: 500 },
    );
  }

  const request = await readChatRequest(req);

  if ("error" in request) {
    return Response.json(
      { error: request.error },
      { status: 400 },
    );
  }

  const { messages, system } = request;
  const approvalSecret = toolApprovalSecret();

  if (
    approvalSecret === undefined &&
    answersToolApproval(messages)
  ) {
    return Response.json(
      { error: "Set TOOL_APPROVAL_SECRET to use tool approvals." },
      { status: 500 },
    );
  }

  const google = createGoogleGenerativeAI({ apiKey });
  const aiSDKTools = { ...request.frontendTools };

  const result = streamText({
    abortSignal: req.signal,
    model: google(
      process.env.GEMINI_MODEL || "gemini-3.5-flash-lite"
    ),
    messages: await convertToModelMessages(
      messages,
      { tools: aiSDKTools }
    ),
    system,
    tools: aiSDKTools,
    experimental_toolApprovalSecret: approvalSecret,
  });

  return result.toUIMessageStreamResponse({
    sendReasoning: true,
    onError: (error) =>
      error instanceof Error ? error.message : String(error),
  });
}
