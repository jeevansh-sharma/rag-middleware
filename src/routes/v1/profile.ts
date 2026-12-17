import { Router } from "express";
import { authenticate } from "../../middleware/authMiddleware";
import { getDashboard, getHistory } from "../../controllers/profile.controller";
import { success } from "zod";

const router = Router();

router.get("/dashboard", authenticate, getDashboard);
router.get("/history", authenticate, getHistory)
router.get("/models",async (req,res) =>{
    try{
    const response = await fetch(
  `${process.env.LITELLM_BASE_URL}/v1/models`,
  {
    headers: {
      Authorization: `Bearer ${process.env.LITELLM_API_KEY}`,
    },
  }
);

const result = await response.json();

const models = result.data.map((model: { id: string }) => model.id);
res.status(200).json({
    success: true,
    data: models
})
}catch(error){
    console.log("connection to litellm error",error);
    res.status(500).json({
        success: false,
        message: "Connection to LiteLLM error"
    })
}
})

export default router