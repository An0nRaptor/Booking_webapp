import { Router } from "express";
import { rateLimit, route, signToken } from "../lib.js";
import { cleanupDemos, createDemo } from "../demo.js";

const router = Router();

router.post(
    "/demo",
    rateLimit({ max: 5, windowMs: 60 * 60 * 1000, message: "Too many demo accounts from your network. Please try again in an hour." }),
    route(async (_req, res) => {
        // Tidy up expired demos first (cheap when there are none).
        await cleanupDemos().catch(err => console.error("demo cleanup", err));
        const user = await createDemo();
        res.status(201).json({ token: signToken(user), user: user.toPublic() });
    })
);

export default router;
