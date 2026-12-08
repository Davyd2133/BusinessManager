
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const email = "admin@example.com";
  const password = "Admin12345!";

  await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      name: "Адміністратор",
      email,
      passwordHash: await bcrypt.hash(password, 12)
    }
  });

  if (await prisma.client.count() === 0) {
    await prisma.client.createMany({
      data: [
        {
          name: "ТОВ Альфа",
          email: "alpha@example.com",
          phone: "+380501112233"
        },
        {
          name: "ТОВ Вектор",
          email: "vector@example.com",
          phone: "+380671234567"
        }
      ]
    });
  }

  if (await prisma.product.count() === 0) {
    await prisma.product.createMany({
      data: [
        {
          name: "Ноутбук Lenovo",
          price: 28000,
          stock: 10
        },
        {
          name: "Монітор Samsung",
          price: 7500,
          stock: 15
        },
        {
          name: "Клавіатура Logitech",
          price: 1200,
          stock: 30
        }
      ]
    });
  }

  console.log("Початкові дані створено");
}

main()
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
