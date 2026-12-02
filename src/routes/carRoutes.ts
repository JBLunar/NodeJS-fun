// =====================================================================
// carRoutes.ts  (placering: src/routes/carRoutes.ts)
//
// Routeren er "tjeneren": den kobler en URL + HTTP-metode sammen med
// den rigtige metode i controlleren. Selve arbejdet sker i controlleren.
//
// Routeren bliver sat på /api/cars i index.ts, så "/" her betyder
// /api/cars, og "/:id" betyder /api/cars/:id
// =====================================================================

// Importerer Router fra Express, så vi kan lave routes i en separat fil
import { Router } from "express";

// Importerer controller-instansen (lille c) fra controller-mappen
// ("../" = gå én mappe op, fra routes/ til src/, og så ned i controller/)
import { carController } from "../controller/carController.js";

// Opretter en ny router – en "mini-app" vi kan tilføje routes til
const routes = Router();

// HTTP-metode + sti  →  controller-metode
// Bemærk: vi skriver carController.getRecords UDEN () – vi GIVER funktionen
// til routeren, så Express selv kan kalde den, når nogen besøger URL'en

// GET /api/cars        → hent alle biler
routes.get("/", carController.getRecords);

// GET /api/cars/:id    → hent én bil (:id er en dynamisk route!)
routes.get("/:id", carController.getRecord);

// POST /api/cars       → opret en bil (data sendes i body)
routes.post("/", carController.createRecord);

// PUT /api/cars/:id    → opdater en bil (id i URL'en, nye data i body)
routes.put("/:id", carController.updateRecord);

// DELETE /api/cars/:id → slet en bil
routes.delete("/:id", carController.deleteRecord);

// Eksporterer routeren, så index.ts kan importere og bruge den
export const carRoutes = routes;
