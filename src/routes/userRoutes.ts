// =====================================================================
// userRoutes.ts  (placering: src/routes/userRoutes.ts)
//
// Præcis samme opbygning som carRoutes.ts – bare for brugere.
// Sættes på /api/users i index.ts
// =====================================================================

// Importerer Router fra Express
import { Router } from "express";

// Importerer controller-instansen
import { userController } from "../controller/userController.js";

// Opretter en ny router
const routes = Router();

// GET /api/users        → hent alle brugere (uden passwords!)
routes.get("/", userController.getRecords);

// GET /api/users/:id    → hent én bruger
routes.get("/:id", userController.getRecord);

// POST /api/users       → opret bruger (password hashes)
routes.post("/", userController.createRecord);

// PUT /api/users/:id    → opdater bruger (nyt password hashes)
routes.put("/:id", userController.updateRecord);

// DELETE /api/users/:id → slet bruger
routes.delete("/:id", userController.deleteRecord);

// Eksporterer routeren til index.ts
export const userRoutes = routes;
