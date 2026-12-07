// import "dotenv/config";
// import bcrypt from "bcrypt";
// import { PrismaClient } from "../src/generated/prisma/client.js";
// import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
// import { readFileSync } from "node:fs";

// // Indlæs bilmærker fra JSON-filen
// const brands = JSON.parse(
//   readFileSync("./prisma/data/brands.json", "utf-8")
// );

// const adapter = new PrismaBetterSqlite3({
//   url: process.env.DATABASE_URL ?? "file:./dev.db",
// });

// const prisma = new PrismaClient({ adapter });

// const main = async () => {
//   await prisma.user.deleteMany();

//   const user = await prisma.user.create({
//     data: {
//       firstname: "Test",
//       lastname: "Bruger",
//       email: "test@example.com",
//       password: await bcrypt.hash("password", 10),
//       role: "USER",
//       zipcode: 9000,
//       isActive: true,
//     },
//   });
//   console.log("Seed completed for users:", user);

//   // Opretter mange drivmidler i databasen
//   const fueltypes = await prisma.fueltype.createMany({
//     data: [
//       { title: "Benzin" },
//       { title: "Diesel" },
//       { title: "Hybrid" },
//       { title: "Electricity" },
//       { title: "Coffee" },
//     ],
//   });
//   // Udskriver i terminalen at drivmidler er oprettet
//   console.log("Seed completed for fueltypes:", fueltypes);
// };

// main()
//   .then(() => prisma.$disconnect())
//   .catch(async (error) => {
//     console.error(error);
//     await prisma.$disconnect();
//     process.exit(1);
//   });


/// <reference types="node" />
import { prisma } from "../src/prisma.js";
import { readFileSync } from "node:fs";

const seed = async () => {

  // Indlæser JSON-filer
  const brands = JSON.parse(
    readFileSync("./prisma/data/brands.json", "utf-8")
  );

  const cars = JSON.parse(
    readFileSync("./prisma/data/cars.json", "utf-8")
  );

  // Sletter eksisterende data
  await prisma.car.deleteMany();
  await prisma.brand.deleteMany();

  // Opretter bilmærker
  await prisma.brand.createMany({
    data: brands
  });

  // Opretter biler
  await prisma.car.createMany({
    data: cars
  });

  console.log("Seeding completed");

};

seed().finally(() => prisma.$disconnect());