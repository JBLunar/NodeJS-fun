// =====================================================================
// index.ts  (placering: src/index.ts)
//
// Serverens startpunkt – "værten" der sender requests til de rigtige routere:
//   /api/cars   → carRoutes   → carController   (CRUD for biler)
//   /api/users  → userRoutes  → userController  (CRUD for brugere)
//   /api/auth   → authRouter  → authController  (login, roller, refresh, logout)
//   /           → gameRoutes                     (dine gamle spil-routes)
// =====================================================================

// Importerer dotenv – læser .env-filen ind i process.env
import dotenv from "dotenv";
// Importer Express – det framework vi bygger serveren med
import express from "express";
// Importer cors – lader sider på en ANDEN adresse (f.eks. Live Server) hente data herfra
import cors from "cors";

// Importerer alle vores routere
// VIGTIGT: skriv .js selvom filerne hedder .ts (det skyldes Node + ES modules)
import { carRoutes } from "./routes/carRoutes.js";
import { userRoutes } from "./routes/userRoutes.js";
import { authRouter } from "./routes/authRouter.js";
import { gameRoutes } from "./routes/gameRoutes.js";

// Læs .env filen og læg variablerne ind i process.env
dotenv.config();

// Hent PORT fra .env – hvis den ikke findes, brug '4000' som backup
const port = process.env.PORT || "4000";

// Opret selve Express-app'en
const app = express();

// ---- MIDDLEWARE – kører på ALLE requests, FØR routes -----------------

// Tillad andre sider at hente data fra serveren
app.use(cors());

// Gør det muligt at modtage FORMULAR-data i req.body
// (Postman: Body → x-www-form-urlencoded – lærerens måde)
app.use(express.urlencoded({ extended: true }));

// Gør det muligt at modtage JSON-data i req.body
// (Postman: Body → raw → JSON – bruges fx til /api/auth/refresh)
app.use(express.json());

// ---- ROUTES ----------------------------------------------------------

// Alle bil-routes ligger under /api/cars
app.use("/api/cars", carRoutes);

// Alle bruger-routes ligger under /api/users
app.use("/api/users", userRoutes);

// Login, adgangskontrol, refresh og logout ligger under /api/auth
app.use("/api/auth", authRouter);

// Game-routeren SIDST – den har en "/:id" route, der ellers kunne fange andre stier
app.use(gameRoutes);

// (Den gamle test-route app.get("/users", ...) fra Prisma Client-lektionen er fjernet:
//  den sendte passwords med i svaret! Brug /api/users i stedet.)

// Start serveren, så den lytter efter besøg på porten
app.listen(port, () => {
  console.log(`Server is running on http://localhost:${port}`);
});
