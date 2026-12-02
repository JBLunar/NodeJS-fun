// =====================================================================
// authRouter.ts  (placering: src/routes/authRouter.ts)
//
// Routes til login, adgangskontrol, refresh og logout.
// Sættes på /api/auth i index.ts
//
// Middleware kører i RÆKKEFØLGE fra venstre mod højre:
//   router.get("/sti", trin1, trin2, controller)
// Hvert trin kalder next() for at sende videre – eller svarer selv og stopper.
// =====================================================================

// Importerer Router fra Express
import { Router } from "express";

// Controllere
import { authController } from "../controller/authController.js";
import { userController } from "../controller/userController.js";

// Role-enum'en – her som VÆRDI (Role.ADMIN), derfor uden "type"
import { Role } from "../generated/prisma/enums.js";

const router = Router();

// ---- OFFENTLIGE routes (ingen token krævet) -------------------------

// POST /api/auth/login → email + password → accessToken + refreshToken
router.post("/login", authController.authenticate);

// POST /api/auth/refresh → refreshToken → ny accessToken
// Kræver IKKE access token – formålet er netop at få en ny, når den gamle er udløbet
router.post("/refresh", authController.refreshAccessToken);

// ---- BESKYTTEDE routes (kræver gyldig access token) -----------------

// GET /api/auth/authorize → kun gyldig token (eksempel fra lektion 4)
// authorize 🚪 → userController.getRecords
router.get("/authorize", authController.authorize, userController.getRecords);

// GET /api/auth/users → USER og ADMIN har adgang
// authorize 🚪 → requireRole 🛂 → svar
router.get(
  "/users",
  authController.authorize,
  authController.requireRole(Role.USER, Role.ADMIN),
  (req, res) => {
    res.json({ message: "Access granted" });
  }
);

// GET /api/auth/admin → KUN ADMIN (USER får 403 Forbidden)
// authorize 🚪 → requireRole 🛂 → userController.getRecords
router.get(
  "/admin",
  authController.authorize,
  authController.requireRole(Role.ADMIN),
  userController.getRecords
);

// POST /api/auth/logout → kræver gyldig token (så vi ved HVEM der logger ud)
router.post("/logout", authController.authorize, authController.logout);

// Eksporterer routeren til index.ts
export const authRouter = router;
