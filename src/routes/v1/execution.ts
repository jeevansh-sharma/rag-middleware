import { Router } from "express";
import OpenAI from "openai";
const router = Router();
import dotenv from "dotenv";
import {
  authenticate,
  AuthenticatedRequest,
} from "../../middleware/authMiddleware";
import { randomUUID } from "node:crypto";
import { start } from "node:repl";
import { recordUsage } from "../../config/helpers/profile/profileHelper";
import { success } from "zod";
dotenv.config({ path: "../../.env" });

const client = new OpenAI({
  apiKey: process.env.LITELLM_API_KEY,
  baseURL: "http://localhost:4000/v1",
});

router.post("/ask", authenticate, async (req: AuthenticatedRequest, res) => {
  const question = req.body.question;
  const userId = req.user!.id;
  const model = req.body?.model || "local-llama"
  const requestId = randomUUID();
  const startTime = Date.now();
  const requestedModel = "local-llama";
  let response;
  try {
    const result = await client.chat.completions
      .create({
        model: model,
        messages: [
          {
            role: "user",
            content: question,
          },
        ],
      })
      .withResponse();
    response = result.data;
    const latencyMs = Date.now() - startTime;
    const promptTokens = response.usage?.prompt_tokens ?? 0;
    const completionTokens = response.usage?.completion_tokens ?? 0;
    const totalTokens = response.usage?.total_tokens ?? 0;
    const costHeader = result.response.headers.get("x-litellm-response-cost");
    const parsedCost = costHeader !== null ? Number(costHeader) : null;
    const cost =
      parsedCost !== null && Number.isFinite(parsedCost)
        ? parsedCost.toFixed(8)
        : null;
    try {
      await recordUsage({
        userId,
        requestId,
        model: response.model || requestedModel,
        promptTokens,
        completionTokens,
        totalTokens,
        cost,
        latencyMs,
        status: "success",
      });
    } catch (trackingError) {
      console.log("Usage Tracking Failed:", trackingError);
    }
    console.log("model response", response.choices[0].message.content);
    return res.json({
      answer: response.choices[0].message.content,
    });
  } catch (error) {
    const latencyMs = Date.now() - startTime;
    try {
      await recordUsage({
        userId,
        requestId,
        model: requestedModel,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        cost: null,
        latencyMs,
        status: "failed",
      });
    } catch (trackingError) {
      console.error("Failed request tracking failed:", trackingError);
    }
    console.error("LiteLLm request Failed",error);
    return res.status(502).json({
      success: false,
      message: "Unable to process your request.",
    })
  }
});

export default router;
