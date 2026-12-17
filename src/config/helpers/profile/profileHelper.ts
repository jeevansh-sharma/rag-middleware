
import type { ResultSetHeader, RowDataPacket} from "mysql2";
import pool from "../../database";
import { Usage } from "openai/resources/admin/organization.js";

export interface UsageRecord {
  userId: number;
  requestId: string;
  conversationId?: string | null;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cost: string | null;
  latencyMs: number;
  status: "success" | "failed";
}
interface SummaryRow extends RowDataPacket {
  totalApiCalls: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  successfulCalls: number;
  failedCalls: number;
  estimatedCost: string | null;
}

interface DailyUsageRow extends RowDataPacket {
  date: string;
  apiCalls: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cost: string | null;
}

interface ModelUsageRow extends RowDataPacket {
  model: string;
  apiCalls: number;
  totalTokens: number;
  cost: string | null;
}

interface UsageHistoryRow extends RowDataPacket {
  requestId: string;
  conversationId: string | null;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cost: string | null;
  latencyMs: number | null;
  status: "success" | "failed";
  createdAt: Date;
}

export type UsageRange = "7d" | "30d" | "90d" | "all"
export async function recordUsage(input: UsageRecord): Promise<void> {
  const connection = await pool.getConnection();
  let transactionStarted = false;
 
  try {
    await connection.beginTransaction();
    transactionStarted = true;

    // 1. Store the individual API request.
    await connection.execute<ResultSetHeader>(
      `INSERT INTO usage_logs (
        user_id,
        request_id,
        conversation_id,
        model,
        prompt_tokens,
        completion_tokens,
        total_tokens,
        cost,
        latency_ms,
        status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.userId,
        input.requestId,
        input.conversationId ?? null,
        input.model,
        input.promptTokens,
        input.completionTokens,
        input.totalTokens,
        input.cost,
        input.latencyMs,
        input.status,
      ]
    );

    // 2. Update the user's aggregated usage.
    await connection.execute<ResultSetHeader>(
      `INSERT INTO user_usage (
        user_id,
        total_api_calls,
        total_prompt_tokens,
        total_completion_tokens,
        total_tokens,
        total_cost
      )
      VALUES (?, 1, ?, ?, ?, COALESCE(?, 0))
      ON DUPLICATE KEY UPDATE
        total_api_calls = total_api_calls + 1,
        total_prompt_tokens = total_prompt_tokens + ?,
        total_completion_tokens = total_completion_tokens + ?,
        total_tokens = total_tokens + ?,
        total_cost = total_cost + COALESCE(?, 0)`,
      [
        input.userId,
        input.promptTokens,
        input.completionTokens,
        input.totalTokens,
        input.cost,
        input.promptTokens,
        input.completionTokens,
        input.totalTokens,
        input.cost,
      ]
    );

    await connection.commit();
    transactionStarted = false;
  } catch (error) {
    if (transactionStarted) {
      await connection.rollback();
    }
    throw error;
  } finally {
    connection.release();
  }
}

function getDateFilter(range: UsageRange){
    const days: Record<Exclude<UsageRange,"all">,number> = {
        "7d" : 7,
        "30d" : 30,
        "90d" : 90
    }
    if(range == "all"){
        return {
            condition: "",
            params: []  
        }
    }

    const cutoff = new Date(
        Date.now() - days[range]* 24 *60*60*1000
    )
    return {
        condition : "AND created_at >= ?",
        params: [cutoff]
    }
}

export async function getDashboardData(userId: number, range: UsageRange){
    const filter = getDateFilter(range);
    const [summaryRows] = await pool.execute<SummaryRow[]>(
    `SELECT
      COUNT(*) AS totalApiCalls,
      COALESCE(SUM(prompt_tokens), 0) AS promptTokens,
      COALESCE(SUM(completion_tokens), 0) AS completionTokens,
      COALESCE(SUM(total_tokens), 0) AS totalTokens,
      COUNT(CASE WHEN status = 'success' THEN 1 END) AS successfulCalls,
      COUNT(CASE WHEN status = 'failed' THEN 1 END) AS failedCalls,
      CASE
        WHEN COUNT(cost) = 0 THEN NULL
        ELSE SUM(cost)
      END AS estimatedCost
    FROM usage_logs
    WHERE user_id = ?
    ${filter.condition}`,
    [userId, ...filter.params]
  );

  // 2. Daily token consumption
  const [dailyRows] = await pool.execute<DailyUsageRow[]>(
    `SELECT
      DATE(created_at) AS date,
      COUNT(*) AS apiCalls,
      SUM(prompt_tokens) AS promptTokens,
      SUM(completion_tokens) AS completionTokens,
      SUM(total_tokens) AS totalTokens,
      SUM(cost) AS cost
    FROM usage_logs
    WHERE user_id = ?
    ${filter.condition}
    GROUP BY DATE(created_at)
    ORDER BY DATE(created_at) ASC`,
    [userId, ...filter.params]
  );

  // 3. Model-wise usage
  const [modelRows] = await pool.execute<ModelUsageRow[]>(
    `SELECT
      model,
      COUNT(*) AS apiCalls,
      SUM(total_tokens) AS totalTokens,
      SUM(cost) AS cost
    FROM usage_logs
    WHERE user_id = ?
    ${filter.condition}
    GROUP BY model
    ORDER BY totalTokens DESC`,
    [userId, ...filter.params]
  );
  const summary = summaryRows[0];
  return {
    summary: {
      totalApiCalls: Number(summary.totalApiCalls),
      promptTokens: Number(summary.promptTokens),
      completionTokens: Number(summary.completionTokens),
      totalTokens: Number(summary.totalTokens),
      successfulCalls: Number(summary.successfulCalls),
      failedCalls: Number(summary.failedCalls),
      estimatedCost:
        summary.estimatedCost === null
          ? null
          : String(summary.estimatedCost),
    },
    dailyUsage: dailyRows.map((row) => ({
      date: row.date,
      apiCalls: Number(row.apiCalls),
      promptTokens: Number(row.promptTokens),
      completionTokens: Number(row.completionTokens),
      totalTokens: Number(row.totalTokens),
      cost: row.cost === null ? null : String(row.cost),
    })),

    modelBreakdown: modelRows.map((row) => ({
      model: row.model,
      apiCalls: Number(row.apiCalls),
      totalTokens: Number(row.totalTokens),
      cost: row.cost === null ? null : String(row.cost),
    })),
  }
}

export async function getUsageHistory(userId: number, page: number, limit: number, range: UsageRange){
    const filter = getDateFilter(range);
    const offset = (page - 1) * limit;
    const [rows] = await pool.execute<UsageHistoryRow[]>(
        `SELECT
      request_id AS requestId,
      conversation_id AS conversationId,
      model,
      prompt_tokens AS promptTokens,
      completion_tokens AS completionTokens,
      total_tokens AS totalTokens,
      cost,
      latency_ms AS latencyMs,
      status,
      created_at AS createdAt
    FROM usage_logs
    WHERE user_id = ?
    ${filter.condition}
    ORDER BY created_at DESC
    LIMIT ? OFFSET ?`,
    [userId, ...filter.params, limit, offset]

    )
    
    const [countRows] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) AS totalRecords
    FROM usage_logs
    WHERE user_id = ?
    ${filter.condition}`,
    [userId, ...filter.params]
  );
  const totalRecords = Number(countRows[0].totalRecords)
  return {
    records: rows.map((row) => ({
        ...row,
        promptTokens: Number(row.promptTokens),
        completionTokens: Number(row.completionTokens),
      totalTokens: Number(row.totalTokens),
      latencyMs:
        row.latencyMs === null ? null : Number(row.latencyMs),
      cost: row.cost === null ? null : String(row.cost),
    })),
    pagination:{
        page,
        limit,
        totalRecords,
        totalPages: Math.ceil(totalRecords/limit)
    }
  }

}