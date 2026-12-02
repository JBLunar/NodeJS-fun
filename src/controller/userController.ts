// =====================================================================
// userController.ts  (placering: src/controller/userController.ts)
//
// CRUD for brugere – præcis samme mønster som carController.ts,
// men med SIKKERHED for passwords:
//
//   1. Passwords bliver HASHET med bcrypt, før de gemmes (aldrig klartekst!)
//   2. password og refreshToken sendes ALDRIG tilbage til klienten (omit)
//   3. Vi tager kun de felter fra req.body, som klienten MÅ sende
//      (aldrig ...req.body direkte – så kunne man fx gøre sig selv til ADMIN)
//
//   getRecords   GET     /api/users       → hent alle brugere
//   getRecord    GET     /api/users/:id   → hent én bruger
//   createRecord POST    /api/users       → opret bruger (password hashes)
//   updateRecord PUT     /api/users/:id   → opdater bruger (nyt password hashes)
//   deleteRecord DELETE  /api/users/:id   → slet bruger
// =====================================================================

// Importerer kun TYPERNE Request og Response fra Express
import { Request, Response } from "express";

// Importerer bcrypt – biblioteket der hasher passwords
import bcrypt from "bcrypt";

// Importerer vores fælles Prisma Client – forbindelsen til databasen
import { prisma } from "../prisma.js";

// Importerer Prisma-typerne, som "prisma generate" har lavet ud fra vores modeller
// Bruges til at fortælle TypeScript, hvordan et "opdater bruger"-objekt ser ud
import { Prisma } from "../generated/prisma/client.js";

// Antal "salt rounds" – hvor meget arbejde bcrypt skal lave pr. hash
// 10 er standard: hurtigt nok til login, langsomt nok til at besværliggøre gætteri
const SALT_ROUNDS = 10;

// Felter der ALDRIG må sendes tilbage til klienten
// (true = "udelad dette felt")
// Vi genbruger det samme objekt i alle metoder, så vi aldrig glemmer det ét sted
const hiddenFields = {
  password: true,
  refreshToken: true,
} as const;

class UserController {

  // -------------------------------------------------------------------
  // READ (alle) – GET /api/users
  // -------------------------------------------------------------------
  getRecords = async (req: Request, res: Response) => {
    try {
      const data = await prisma.user.findMany({
        // omit = det modsatte af select: "tag ALT med, UNDTAGEN disse felter"
        omit: hiddenFields,
        // Sortér efter fornavn A → Z
        orderBy: { firstname: "asc" },
      });

      res.json(data);
    } catch (error) {
      console.error(`Fejl i kald af brugere: ${error}`);
      res.status(500).json({ error: "Kunne ikke hente brugere" });
    }
  };

  // -------------------------------------------------------------------
  // READ (én) – GET /api/users/:id
  // -------------------------------------------------------------------
  getRecord = async (req: Request, res: Response) => {
    // URL-værdier er altid tekst → lav om til tal
    const id = Number(req.params.id);

    if (isNaN(id)) {
      res.status(400).json({ error: "Id skal være et tal" });
      return;
    }

    try {
      const data = await prisma.user.findUnique({
        where: { id },
        // Også her: password og refreshToken skal ALDRIG med i svaret
        omit: hiddenFields,
      });

      if (!data) {
        res.status(404).json({ error: `Ingen bruger med id ${id}` });
        return;
      }

      res.json(data);
    } catch (error) {
      console.error(`Fejl i kald af bruger: ${error}`);
      res.status(500).json({ error: "Kunne ikke hente brugeren" });
    }
  };

  // -------------------------------------------------------------------
  // CREATE – POST /api/users
  // Postman: Body → x-www-form-urlencoded
  //   firstname, lastname, email, password, zipcode (+ valgfrit: birthdate)
  // -------------------------------------------------------------------
  createRecord = async (req: Request, res: Response) => {
    // Vi pakker KUN de felter ud, som klienten må sende.
    // role er IKKE med: ellers kunne enhver oprette sig selv som ADMIN!
    // (nye brugere bliver automatisk USER via @default(USER) i schemaet –
    //  en ADMIN sætter du i Prisma Studio)
    // ?? {} = hvis der slet ikke er sendt noget body, brug et tomt objekt (så intet crasher)
    const { firstname, lastname, email, password, zipcode, birthdate } = req.body ?? {};

    // Validering: alle påkrævede felter skal være udfyldt
    // || = "eller" → stop hvis BARE ét felt mangler
    if (!firstname || !lastname || !email || !password || !zipcode) {
      res.status(400).json({
        error: "Felterne firstname, lastname, email, password og zipcode skal udfyldes",
      });
      return;
    }

    // Formular-data er altid tekst – zipcode skal være et tal (Int i schemaet)
    if (isNaN(Number(zipcode))) {
      res.status(400).json({ error: "zipcode skal være et tal" });
      return;
    }

    try {
      // Findes emailen allerede? (email er @unique i schemaet)
      // Uden dette tjek ville create() kaste en fejl → 500 i stedet for en tydelig besked
      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing) {
        // 409 = "Conflict" – det man prøver at oprette, findes allerede
        res.status(409).json({ error: "Der findes allerede en bruger med den email" });
        return;
      }

      // HASHING: laver passwordet om til en hash, der ikke kan regnes baglæns
      // "test123" → "$2b$10$Xy9..." (ca. 60 tegn, ny tilfældig hash hver gang pga. salt)
      // await, fordi hashing med vilje tager lidt tid
      const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

      const data = await prisma.user.create({
        data: {
          firstname,
          lastname,
          email,
          // Vi gemmer HASHEN – aldrig det rigtige password
          password: hashedPassword,
          zipcode: Number(zipcode),
          // birthdate er valgfri: hvis den er sendt, laves teksten om til en dato
          // (fx "2006-05-14"), ellers bruger databasen @default(now())
          ...(birthdate && { birthdate: new Date(birthdate) }),
        },
        // Den nye bruger sendes tilbage – men UDEN password og refreshToken
        omit: hiddenFields,
      });

      // 201 = "Created"
      res.status(201).json(data);
    } catch (error) {
      console.error(`Fejl ved oprettelse af bruger: ${error}`);
      res.status(500).json({ error: "Kunne ikke oprette brugeren" });
    }
  };

  // -------------------------------------------------------------------
  // UPDATE – PUT /api/users/:id
  // Kun de felter der sendes med, bliver ændret.
  // Passwordet hashes KUN hvis der er sendt et nyt.
  // -------------------------------------------------------------------
  updateRecord = async (req: Request, res: Response) => {
    const id = Number(req.params.id);

    if (isNaN(id)) {
      res.status(400).json({ error: "Id skal være et tal" });
      return;
    }

    // Igen: KUN tilladte felter (role er ikke med – den ændres i Studio)
    // ?? {} = hvis der slet ikke er sendt noget body, brug et tomt objekt (så intet crasher)
    const { firstname, lastname, email, password, zipcode, birthdate, isActive } = req.body ?? {};

    // Vi bygger et "opdaterings-objekt" stykke for stykke.
    // Prisma.UserUpdateInput er typen Prisma har genereret for "opdater en bruger"
    const data: Prisma.UserUpdateInput = {};

    // Tilføj kun et felt, hvis klienten faktisk har sendt det
    if (firstname) data.firstname = firstname;
    if (lastname) data.lastname = lastname;
    if (email) data.email = email;

    if (zipcode) {
      if (isNaN(Number(zipcode))) {
        res.status(400).json({ error: "zipcode skal være et tal" });
        return;
      }
      data.zipcode = Number(zipcode);
    }

    // Tekst som "2006-05-14" laves om til en rigtig dato
    if (birthdate) data.birthdate = new Date(birthdate);

    // Formular-data er tekst: "true" → true, alt andet → false
    if (isActive !== undefined) data.isActive = isActive === "true" || isActive === true;

    // Hash KUN hvis der er sendt et nyt password (ellers beholdes det gamle)
    if (typeof password === "string" && password.length > 0) {
      data.password = await bcrypt.hash(password, SALT_ROUNDS);
    }

    // Object.keys(data).length === 0 betyder "objektet er tomt" → intet at opdatere
    if (Object.keys(data).length === 0) {
      res.status(400).json({ error: "Ingen felter at opdatere" });
      return;
    }

    try {
      // Findes brugeren? → ellers 404 (samme tjek som i carController)
      const exists = await prisma.user.findUnique({ where: { id } });
      if (!exists) {
        res.status(404).json({ error: `Ingen bruger med id ${id}` });
        return;
      }

      const updated = await prisma.user.update({
        where: { id },
        data,
        omit: hiddenFields,
      });

      res.status(200).json(updated);
    } catch (error) {
      // Fejler fx hvis den nye email allerede bruges af en anden bruger
      console.error(`Fejl ved opdatering af bruger: ${error}`);
      res.status(500).json({ error: "Kunne ikke opdatere brugeren" });
    }
  };

  // -------------------------------------------------------------------
  // DELETE – DELETE /api/users/:id
  // -------------------------------------------------------------------
  deleteRecord = async (req: Request, res: Response) => {
    const id = Number(req.params.id);

    if (isNaN(id)) {
      res.status(400).json({ error: "Id skal være et tal" });
      return;
    }

    try {
      const exists = await prisma.user.findUnique({ where: { id } });
      if (!exists) {
        res.status(404).json({ error: `Ingen bruger med id ${id}` });
        return;
      }

      await prisma.user.delete({ where: { id } });

      res.status(200).json({ message: `Bruger nr. ${id} er slettet` });
    } catch (error) {
      console.error(`Fejl ved sletning af bruger: ${error}`);
      res.status(500).json({ error: "Kunne ikke slette brugeren" });
    }
  };
}

// Én instans af klassen, som routeren bruger
export const userController = new UserController();
