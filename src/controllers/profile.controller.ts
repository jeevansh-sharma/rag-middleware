import { Request, Response } from "express";
import { getDashboardData, getUsageHistory, UsageRange } from "../config/helpers/profile/profileHelper";
import { AuthenticatedRequest } from "../middleware/authMiddleware";


const allowedRanges: UsageRange[] = ["7d","30d","90d","all"]

export async function getDashboard(
    req: AuthenticatedRequest,
    res: Response
){
    try{
        const rangeParam = req.query.range;
        const range: UsageRange = typeof rangeParam === "string" && allowedRanges.includes(rangeParam as UsageRange) ? (rangeParam as UsageRange) : "7d";
        const userId = req.user!.id;
        const dashboard = await getDashboardData(userId,range);

        res.status(200).json({
            success : true,
            data: dashboard
        })
    }catch(error){
        console.log("dashboard api error", error);
        res.status(500).json({
            success: false,
            message: "Failed to fetch dashboard data"
        })
    }
}

export async function getHistory(
    req: AuthenticatedRequest,
    res: Response
){
    try{
        const rangeParam = req.query.range;
        const range: UsageRange = typeof rangeParam === "string" && allowedRanges.includes(rangeParam as UsageRange) ? (rangeParam as UsageRange) : "7d";
        const userId = req.user!.id;
        const page = req.query?.page ? Number(req.query.page) : 1;
        const limit = req.query?.limit ?  Number(req.query.limit) : 10;
        console.log(userId,page,limit,"dfdsfsdsdds")
        const historyData = await getUsageHistory(userId, page,limit,range)
        res.status(200).json({
            success: true,
            data: historyData
        })
    }catch(error){
        console.log("History api error",error);
        res.status(500).json({
            success: false,
            message: "Failed to fetch history data"
        })
    }
}