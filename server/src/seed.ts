import { prisma } from "./db.js";
async function main() {
  const match = await prisma.match.upsert({
    where: {
      id: "demo",
    },
    update: {},
    create: {
      id: "demo",
      name: "Krikbuzz Live Demo Match",
      status: "LIVE",
    },
  });

  console.log("Demo match ready:", match.name);
}
main()
  .catch((error) => {
    console.error("Seed error:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });