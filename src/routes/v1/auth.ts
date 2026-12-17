import { Router } from "express";
import { loginController, logoutController, refreshController, signupController, userByIdController } from "../../controllers/auth.controller"
import { authenticate } from "../../middleware/authMiddleware";
const router = Router();

router.post("/signup", signupController);
router.post("/login", loginController);
router.post("/refresh", refreshController);
router.post("/logout", logoutController)
router.get("/me",authenticate,userByIdController)
export default router;

