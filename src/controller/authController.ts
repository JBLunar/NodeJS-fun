// =====================================================================
// authController.ts  (placering: src/controller/authController.ts)
//
// Håndterer ALT der har med login og adgang at gøre:
//
//   🔑 AUTHENTICATION = "HVEM er du?"   → login med email + password
//   🛂 AUTHORIZATION  = "HVAD må du?"   → tjek token og rolle
//
// Metoder:
//   generateToken()      → laver en JWT (access eller refresh)
//   authenticate()       → LOGIN: tjekker email + password, giver tokens
//   authorize()          → MIDDLEWARE: tjekker at access token er gyldig
//   requireRole()        → MIDDLEWARE: tjekker at brugeren har den rigtige rolle
//   refreshAccessToken() → giver en NY access token ud fra en refresh token
//   logout()             → fjerner refresh token fra databasen
//
// Flowet:
//   1. Login  → får accessToken (15 min) + refreshToken (7 dage)
//   2. Kald beskyttede routes med "Authorization: Bearer <accessToken>"
//   3. accessToken udløbet? → send refreshToken til /refresh → ny accessToken
//   4. Logout → refreshToken slettes, så den ikke kan bruges igen
// =====================================================================

// Request/Response kender du. NextFunction er typen for next() i middleware
import { Request, Response, NextFunction } from "express";

// jsonwebtoken – laver (sign) og tjekker (verify) JWT'er
import jwt from "jsonwebtoken";

// bcrypt – sammenligner passwords (og refresh tokens) med deres hash
import bcrypt from "bcrypt";

// Vores fælles Prisma Client
import { prisma } from "../prisma.js";

// Role-enum'en (USER / ADMIN) som "prisma generate" har lavet ud fra schemaet
// "import type" = vi bruger den kun som TYPE her, ikke som værdi
import type { Role } from "../generated/prisma/enums.js";

// ---------------------------------------------------------------------
// Udvider Express' Request-type med en "user"-egenskab
// Så kan authorize() gemme brugerens id på req.user,
// og senere middleware/controllers kan læse det (req.user?.id)
// ---------------------------------------------------------------------
declare global {
  namespace Express {
    interface Request {
      // ? = valgfri – den findes kun EFTER authorize() har godkendt tokenen
      user?: { id: number };
    }
  }
}

// ---------------------------------------------------------------------
// Beskriver hvad der ligger inde i vores JWT (payload)
// exp  = udløbstidspunkt (sættes automatisk af jwt.sign)
// data = det vi selv putter i: brugerens id
// (OBS: en JWT er IKKE krypteret – alle kan læse payload.
//  Derfor kun id'et – ALDRIG passwords eller andet hemmeligt!)
// ---------------------------------------------------------------------
interface TokenPayload {
  exp: number;
  data: {
    id: number;
  };
}

export class AuthController {

  // -------------------------------------------------------------------
  // generateToken – laver en signeret JWT
  // type "access"  → kort levetid (15 min), bruges til beskyttede routes
  // type "refresh" → lang levetid (7 dage), bruges til at få ny access token
  // -------------------------------------------------------------------
  generateToken = (user: { id: number }, type: "access" | "refresh") => {
    // Vælg den rigtige hemmelige nøgle fra .env
    // ? : er en "kort if/else": betingelse ? hvis-sand : hvis-falsk
    const secret = type === "access"
      ? process.env.JWT_ACCESS_SECRET
      : process.env.JWT_REFRESH_SECRET;

    // Mangler nøglen i .env, kan vi ikke lave en sikker token → stop med en fejl
    if (!secret) {
      throw new Error("JWT secret is missing");
    }

    // Levetid i SEKUNDER: 900 = 15 min, 604800 = 7 dage
    const expiresIn = type === "access" ? 900 : 604800;

    // jwt.sign(payload, nøgle, indstillinger) → returnerer token-teksten
    // Tokenen ser sådan ud:  header.payload.signature
    // Signaturen beviser, at det var OS der lavede den, og at ingen har ændret den
    return jwt.sign(
      { data: { id: user.id } },
      secret,
      { expiresIn, algorithm: "HS256" }
    );
  };

  // -------------------------------------------------------------------
  // authenticate – LOGIN  (POST /api/auth/login)
  // Postman: Body → x-www-form-urlencoded → email + password
  // -------------------------------------------------------------------
  authenticate = async (req: Request, res: Response) => {
    try {
      // ?? {} = hvis req.body mangler helt, brug et tomt objekt (så intet crasher)
      const { email, password } = req.body ?? {};

      // Begge skal være tekst – ellers mangler de
      if (typeof email !== "string" || typeof password !== "string") {
        return res.status(400).json({ message: "Email and password are required" });
      }

      // Find brugeren ud fra email (email er @unique → findUnique virker)
      const user = await prisma.user.findUnique({
        where: { email },
      });

      // 401 = "Unauthorized" (ikke logget ind / forkerte oplysninger)
      // Vi siger med vilje IKKE "email findes ikke" – så kunne en hacker
      // gætte hvilke emails der er oprettet. Samme besked i begge tilfælde.
      if (!user) {
        return res.status(401).json({ message: "Invalid email or password" });
      }

      // bcrypt.compare hasher det indtastede password på samme måde
      // og tjekker om det matcher hashen i databasen → true eller false
      const isValid = await bcrypt.compare(password, user.password);

      if (!isValid) {
        return res.status(401).json({ message: "Invalid email or password" });
      }

      // 403 = "Forbidden" – vi ved hvem du er, men du må ikke (endnu)
      // isActive er false som standard → sæt den til true i Prisma Studio!
      if (!user.isActive) {
        return res.status(403).json({ message: "User is not active" });
      }

      // Alt OK → lav begge tokens
      // this = denne AuthController (virker fordi metoderne er arrow functions)
      const accessToken = this.generateToken(user, "access");
      const refreshToken = this.generateToken(user, "refresh");

      // Gem en HASH af refresh tokenen – samme princip som med passwords:
      // hvis databasen bliver lækket, kan tokens ikke bruges direkte
      const hashedRefreshToken = await bcrypt.hash(refreshToken, 10);

      await prisma.user.update({
        where: { id: user.id },
        data: { refreshToken: hashedRefreshToken },
      });

      // Send begge tokens til klienten (status 200 OK)
      return res.json({ accessToken, refreshToken });

    } catch (error) {
      console.error("Authentication error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  };

  // -------------------------------------------------------------------
  // authorize – MIDDLEWARE: "dørmanden" 🚪
  // Kører FØR controlleren. Gyldig token → next() → videre.
  // Ugyldig/manglende token → 401, og controlleren kører aldrig.
  //
  // Postman: Authorization-fanen → Bearer Token → indsæt accessToken
  // (sender headeren:  Authorization: Bearer eyJhbGciOi...)
  // -------------------------------------------------------------------
  authorize = (req: Request, res: Response, next: NextFunction) => {
    // Hent Authorization-headeren
    const authorization = req.headers.authorization;

    // Skal starte med "Bearer " (med mellemrum)
    // ?. = "hvis authorization findes" – ellers bliver det undefined (intet crash)
    if (!authorization?.startsWith("Bearer ")) {
      return res.status(401).json({ message: "Access token required" });
    }

    // Fjern de første 7 tegn ("Bearer ") → tilbage er selve tokenen
    const token = authorization.slice(7);

    const secret = process.env.JWT_ACCESS_SECRET;

    if (!secret) {
      return res.status(500).json({ message: "JWT secret is missing" });
    }

    try {
      // jwt.verify tjekker 2 ting: er signaturen ægte, og er tokenen udløbet?
      // Fejler en af dem, kaster den en fejl → vi havner i catch
      const decoded = jwt.verify(token, secret, {
        algorithms: ["HS256"],
      });

      // Sikkerhedstjek: indeholder tokenen faktisk { data: { id: <heltal> } }?
      if (
        typeof decoded === "string" ||
        typeof decoded.data !== "object" ||
        decoded.data === null ||
        !Number.isInteger(decoded.data.id)
      ) {
        return res.status(401).json({ message: "Invalid token" });
      }

      // Nu ved vi at payload har den form, TokenPayload beskriver
      const payload = decoded as TokenPayload;

      // Gem brugerens id på requestet, så næste trin kan bruge det
      req.user = { id: payload.data.id };

      // ✅ Send requestet videre til næste middleware/controller
      next();

    } catch (error) {
      // Forkert signatur, udløbet token, eller noget andet galt
      return res.status(401).json({ message: "Invalid or expired token" });
    }
  };

  // -------------------------------------------------------------------
  // requireRole – MIDDLEWARE: tjekker brugerens ROLLE
  // Bruges EFTER authorize (den skal bruge req.user.id)
  //
  // Eksempel i routeren:
  //   authController.requireRole(Role.ADMIN)            → kun ADMIN
  //   authController.requireRole(Role.USER, Role.ADMIN) → begge
  //
  // ...roles = "rest parameter": samler ALLE argumenterne i et array
  // Funktionen RETURNERER en ny middleware-funktion (en "funktion der laver en funktion")
  // -------------------------------------------------------------------
  requireRole = (...roles: Role[]) => {
    return async (req: Request, res: Response, next: NextFunction) => {
      try {
        // id'et blev gemt af authorize()
        const id = req.user?.id;

        if (!id) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        // Hent rollen fra DATABASEN (ikke fra tokenen) – så hvis en ADMIN
        // bliver nedgraderet, gælder det med det samme, også for gamle tokens
        const user = await prisma.user.findUnique({
          where: { id },
          select: { role: true, isActive: true },
        });

        // Findes ikke, eller er deaktiveret → 403 "Forbidden"
        if (!user || !user.isActive) {
          return res.status(403).json({ message: "Access denied" });
        }

        // Er brugerens rolle en af de tilladte?
        // .includes() = "findes denne værdi i arrayet?"
        if (!roles.includes(user.role)) {
          return res.status(403).json({ message: "Insufficient permissions" });
        }

        // ✅ Rigtig rolle → videre
        next();

      } catch (error) {
        console.error(error);
        return res.status(500).json({ message: "Internal server error" });
      }
    };
  };

  // -------------------------------------------------------------------
  // refreshAccessToken – POST /api/auth/refresh
  // Giver en NY access token, uden at brugeren skal logge ind igen
  // Postman: Body → raw → JSON:  { "refreshToken": "DIN_REFRESH_TOKEN" }
  // -------------------------------------------------------------------
  refreshAccessToken = async (req: Request, res: Response) => {
    try {
      const { refreshToken } = req.body ?? {};

      if (typeof refreshToken !== "string" || !refreshToken) {
        return res.status(401).json({ message: "Refresh token required" });
      }

      // OBS: REFRESH-nøglen her – ikke access-nøglen
      const secret = process.env.JWT_REFRESH_SECRET;

      if (!secret) {
        return res.status(500).json({ message: "JWT secret is missing" });
      }

      // Samme tjek som i authorize: ægte signatur + ikke udløbet
      const decoded = jwt.verify(refreshToken, secret, {
        algorithms: ["HS256"],
      });

      if (
        typeof decoded === "string" ||
        typeof decoded.data !== "object" ||
        decoded.data === null ||
        !Number.isInteger(decoded.data.id)
      ) {
        return res.status(401).json({ message: "Invalid refresh token" });
      }

      const payload = decoded as TokenPayload;

      // Find brugeren
      const user = await prisma.user.findUnique({
        where: { id: payload.data.id },
      });

      // Ingen bruger, ikke aktiv, eller logget ud (refreshToken er null)
      if (!user || !user.isActive || !user.refreshToken) {
        return res.status(401).json({ message: "Invalid refresh token" });
      }

      // Matcher tokenen den hash vi gemte ved login?
      // (en gammel token fra før et nyt login vil IKKE matche)
      const isValid = await bcrypt.compare(refreshToken, user.refreshToken);

      if (!isValid) {
        return res.status(401).json({ message: "Invalid refresh token" });
      }

      // ✅ Alt OK → ny access token
      const accessToken = this.generateToken(user, "access");

      return res.json({ accessToken });

    } catch (error) {
      // jwt.verify fejlede (udløbet eller forfalsket)
      return res.status(401).json({ message: "Invalid or expired refresh token" });
    }
  };

  // -------------------------------------------------------------------
  // logout – POST /api/auth/logout
  // Kræver authorize FØRST (så vi ved hvem der logger ud)
  // -------------------------------------------------------------------
  logout = async (req: Request, res: Response) => {
    try {
      const id = req.user?.id;

      if (!id) {
        return res.status(401).json({ message: "Unauthorized" });
      }

      // Sæt refreshToken til null → den gamle refresh token virker ikke mere
      // (updateMany fejler ikke, hvis brugeren ikke findes – den opdaterer bare 0 rækker)
      await prisma.user.updateMany({
        where: { id },
        data: { refreshToken: null },
      });

      // OBS: en allerede udstedt access token virker stadig, til den udløber (max 15 min)
      return res.json({ message: "Logged out successfully" });

    } catch (error) {
      console.error(error);
      return res.status(500).json({ message: "Internal server error" });
    }
  };
}

// Én instans, som routeren bruger
export const authController = new AuthController();
