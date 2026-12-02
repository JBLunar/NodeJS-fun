// =====================================================================
// carController.ts  (placering: src/controller/carController.ts)
//
// Controlleren er "kokken" i restauranten:
//   index.ts   = værten     → sender dig til det rigtige område (/api/cars)
//   carRoutes  = tjeneren   → tager imod bestillingen (GET, POST, PUT, DELETE)
//   controller = kokken     → laver arbejdet: snakker med databasen og svarer
//
// Klassen har 5 metoder – én for hver CRUD-handling:
//   getRecords   GET     /api/cars       → hent ALLE biler      (Read)
//   getRecord    GET     /api/cars/:id   → hent ÉN bil          (Read)
//   createRecord POST    /api/cars       → opret en bil         (Create)
//   updateRecord PUT     /api/cars/:id   → opdater en bil       (Update)
//   deleteRecord DELETE  /api/cars/:id   → slet en bil          (Delete)
//
// "Record" = en række i en tabel. getRecords = "hent rækker".
// =====================================================================

// Importerer kun TYPERNE Request og Response fra Express
// – så TypeScript ved hvad req (det der kommer ind) og res (det vi sender ud) er
import { Request, Response } from "express";

// Importerer vores fælles Prisma Client – forbindelsen til databasen
// ("../" = gå én mappe op, fra controller/ til src/)
import { prisma } from "../prisma.js";

// En klasse er en "skabelon". Vi samler alle bil-metoderne i én klasse,
// så alt der har med biler at gøre ligger ét sted.
class CarController {

  // -------------------------------------------------------------------
  // READ (alle) – GET /api/cars
  // Henter ALLE biler fra databasen
  // -------------------------------------------------------------------
  // Metoderne skrives som arrow functions ( = async (...) => {} ),
  // fordi routeren får metoden "alene" (carController.getRecords).
  // En arrow function husker altid hvilket objekt den hører til – det gør
  // en almindelig metode ikke. Så: skriv ALTID controller-metoder sådan her.
  getRecords = async (req: Request, res: Response) => {
    // try = "prøv det her..." – catch = "...og hvis det fejler, gør det her"
    try {
      // findMany() = "find mange" – henter ALLE rækker fra cars-tabellen
      // await = vent på at databasen svarer, før vi går videre
      const data = await prisma.car.findMany({
        // select = vælg KUN de felter vi skal bruge (true = "tag med")
        select: {
          // id SKAL med – ellers kan frontenden ikke hente/opdatere/slette
          // en bestemt bil bagefter (de routes bruger alle /:id)
          id: true,
          model: true,
          // brand er RELATIONEN til Brand-modellen – true henter hele mærket
          // med (id, title, logo), så vi får "Volvo" i stedet for bare brandId: 1
          brand: true,
        },
        // orderBy = sortér resultatet
        // 'asc' = stigende (A → Z), 'desc' = faldende (Z → A)
        orderBy: {
          model: "asc",
        },
      });

      // Sender bilerne tilbage som JSON (status 200 OK er standard)
      res.json(data);
    } catch (error) {
      // Noget gik galt på serveren (f.eks. databasen svarer ikke)
      // console.error viser fejlen i TERMINALEN – til dig som udvikler
      console.error(`Fejl i kald af biler: ${error}`);

      // 500 = "serverfejl" – og vi sender et svar til KLIENTEN (Postman/browser),
      // ellers ville den bare vente for evigt
      res.status(500).json({ error: "Kunne ikke hente biler" });
    }
  };

  // -------------------------------------------------------------------
  // READ (én) – GET /api/cars/:id
  // Henter ÉN bestemt bil ud fra dens id
  // -------------------------------------------------------------------
  getRecord = async (req: Request, res: Response) => {
    // Henter id fra URL'en – /api/cars/3 giver req.params.id = "3"
    // VIGTIGT: req.params er ALTID tekst, men id i databasen er et tal (Int)
    // Derfor laver vi det om til et tal med Number()
    const id = Number(req.params.id);

    // Hvis nogen skriver /api/cars/abc, giver Number("abc") = NaN ("Not a Number")
    // isNaN() tjekker for det
    if (isNaN(id)) {
      // 400 = "Bad Request" – klienten har sendt noget forkert
      res.status(400).json({ error: "Id skal være et tal" });
      // return stopper funktionen her, så vi ikke fortsætter ned i koden
      return;
    }

    try {
      // findUnique() = find præcis ÉN række ud fra et unikt felt (her id)
      // { id } er en kort måde at skrive { id: id } på
      const data = await prisma.car.findUnique({
        where: { id },
      });

      // Findes bilen ikke, giver findUnique null (ingenting)
      // !data betyder "hvis data er tom/null"
      if (!data) {
        // 404 = "Not Found" – samme idé som i din gameRoutes.ts
        res.status(404).json({ error: `Ingen bil med id ${id}` });
        return;
      }

      // Sender den ene bil som JSON
      res.json(data);
    } catch (error) {
      console.error(`Fejl i kald af bil: ${error}`);
      res.status(500).json({ error: "Kunne ikke hente bilen" });
    }
  };

  // -------------------------------------------------------------------
  // CREATE – POST /api/cars
  // Opretter en ny bil ud fra data i request body
  // -------------------------------------------------------------------
  createRecord = async (req: Request, res: Response) => {
    // req.body = de data klienten sender med – typisk fra en HTML-formular
    // I Postman: Body → x-www-form-urlencoded → key: model, value: Polestar 2 osv.
    // HUSK: kræver app.use(express.urlencoded({ extended: true })) i index.ts
    // – ellers er req.body undefined!
    // OBS: formular-data er ALTID tekst – brandId kommer som "1", ikke 1
    // Destructuring: pakker model og brandId ud af req.body i én linje
    // ?? {} = hvis der slet ikke er sendt noget body, brug et tomt objekt (så intet crasher)
    const { model, brandId } = req.body ?? {};

    // Validering: tjek at begge felter er sendt med
    // || = "eller" → stop hvis BARE ét af felterne mangler
    // (&& ville betyde "og" → kun stop hvis BEGGE mangler – forkert her!)
    if (!model || !brandId) {
      res.status(400).json({ error: "Alle felter skal udfyldes (model og brandId)" });
      return;
    }

    try {
      // create() = opret en ny række i cars-tabellen
      // data: { ... } = værdierne den nye række skal have
      const data = await prisma.car.create({
        data: {
          model: model,
          // brandId kan komme som tekst – Number() sikrer at det er et tal,
          // ligesom brands.id (foreign key og primary key skal have samme type!)
          brandId: Number(brandId),
        },
      });

      // 201 = "Created" – betyder "noget nyt blev oprettet"
      // Vi sender hele den nye række tilbage – inkl. det id den fik i databasen
      res.status(201).json(data);
    } catch (error) {
      // Fejler f.eks. hvis brandId ikke findes i brands-tabellen
      // (din foreign key "cars_brandId_fkey" stopper det – ligesom Spøgelsesbilen!)
      console.error(`Fejl ved oprettelse af bil: ${error}`);
      res.status(500).json({ error: "Kunne ikke oprette bilen" });
    }
  };

  // -------------------------------------------------------------------
  // UPDATE – PUT /api/cars/:id
  // Opdaterer en eksisterende bil
  // Kombinerer getRecord (id fra URL'en) og createRecord (data fra body)
  // -------------------------------------------------------------------
  updateRecord = async (req: Request, res: Response) => {
    // HVILKEN bil? → fra URL'en (/api/cars/3)
    const id = Number(req.params.id);
    // HVAD skal den ændres til? → fra body
    // ?? {} = hvis der slet ikke er sendt noget body, brug et tomt objekt (så intet crasher)
    const { model, brandId } = req.body ?? {};

    // Samme tjek som i getRecord
    if (isNaN(id)) {
      res.status(400).json({ error: "Id skal være et tal" });
      return;
    }

    // Samme tjek som i createRecord
    if (!model || !brandId) {
      res.status(400).json({ error: "Alle felter skal udfyldes (model og brandId)" });
      return;
    }

    try {
      // Findes bilen overhovedet? (samme findUnique som i getRecord)
      // Uden dette tjek ville update() kaste en fejl → klienten får 500,
      // men det er jo ikke serverens skyld – det er et forkert id → 404
      const exists = await prisma.car.findUnique({ where: { id } });
      if (!exists) {
        res.status(404).json({ error: `Ingen bil med id ${id}` });
        return;
      }

      // update() har brug for to ting:
      //   where = HVILKEN række der skal ændres
      //   data  = HVAD den skal ændres til
      const data = await prisma.car.update({
        where: { id },
        data: {
          model: model,
          brandId: Number(brandId),
        },
      });

      // 200 = "OK" – sender den opdaterede bil tilbage
      // (lærerens eksempel bruger 201, men 201 = "Created" passer bedst til
      // NYE rækker – ved en opdatering er 200 den gængse statuskode)
      res.status(200).json(data);
    } catch (error) {
      // update() kan stadig fejle, f.eks. hvis brandId ikke findes i brands
      // (foreign key!) eller hvis databasen ikke svarer
      console.error(`Fejl ved opdatering af bil: ${error}`);
      res.status(500).json({ error: "Kunne ikke opdatere bilen" });
    }
  };

  // -------------------------------------------------------------------
  // DELETE – DELETE /api/cars/:id
  // Sletter en bil
  // -------------------------------------------------------------------
  deleteRecord = async (req: Request, res: Response) => {
    // HVILKEN bil? → fra URL'en
    const id = Number(req.params.id);

    if (isNaN(id)) {
      res.status(400).json({ error: "Id skal være et tal" });
      return;
    }

    try {
      // Findes bilen overhovedet? (samme tjek som i updateRecord)
      // Uden dette tjek ville delete() kaste en fejl → 500 i stedet for 404
      const exists = await prisma.car.findUnique({ where: { id } });
      if (!exists) {
        res.status(404).json({ error: `Ingen bil med id ${id}` });
        return;
      }

      // delete() = slet præcis den række der matcher where
      await prisma.car.delete({
        where: { id },
      });

      // Sender en bekræftelse tilbage
      res.status(200).json({ message: `Bil nr. ${id} er slettet` });
    } catch (error) {
      // Fejler f.eks. hvis databasen ikke svarer
      console.error(`Fejl ved sletning af bil: ${error}`);
      res.status(500).json({ error: "Kunne ikke slette bilen" });
    }
  };
}

// Opretter ÉN instans (et rigtigt objekt) af klassen med new ... ()
// Klassen hedder CarController (stort C), instansen carController (lille c)
// Routeren importerer denne og bruger dens metoder
export const carController = new CarController();
