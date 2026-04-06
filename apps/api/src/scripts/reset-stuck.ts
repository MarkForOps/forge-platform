import "../env";
import { prisma } from "../lib/prisma";

async function main() {
  const r = await prisma.project.updateMany({
    where: { status: "BUILDING" },
    data: { status: "PENDING", currentStage: 0 },
  });
  console.log(`Reset ${r.count} stuck project(s) back to PENDING.`);
  await prisma.$disconnect();
}

main().catch(e => { console.error(e.message); process.exit(1); });
