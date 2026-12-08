
import "dotenv/config";
import express from "express";
import cors from "cors";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { PrismaClient, Prisma } from "@prisma/client";
import { z, ZodError } from "zod";

const app = express();
const db = new PrismaClient();

const PORT = Number(process.env.PORT || 4000);
const SECRET = process.env.JWT_SECRET;

if (!SECRET || SECRET.length < 32) {
  throw new Error("Налаштуйте JWT_SECRET у .env");
}

app.use(cors({
  origin: process.env.FRONTEND_URL
}));
app.use(express.json());

const wrap = fn => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

const id = req =>
  z.coerce.number().int().positive().parse(req.params.id);

const nameField = z.string().trim().min(1).max(160);
const amountField = z.coerce.number()
  .finite().nonnegative().max(100000000);

const clientSchema = z.object({
  name: nameField,
  email: z.union([
    z.string().email(),
    z.literal("")
  ]).optional(),
  phone: z.string().max(40).optional()
});

const productSchema = z.object({
  name: nameField,
  price: amountField,
  stock: z.coerce.number().int().nonnegative()
});

const expenseSchema = z.object({
  title: nameField,
  amount: amountField
});

const orderSchema = z.object({
  clientId: z.coerce.number().int().positive(),
  items: z.array(z.object({
    productId: z.coerce.number().int().positive(),
    quantity: z.coerce.number().int().positive()
  })).min(1)
});

const statusSchema = z.object({
  status: z.enum([
    "NEW", "PROCESSING", "COMPLETED", "CANCELLED"
  ])
});

const json = value =>
  JSON.parse(JSON.stringify(value));

// Перевірка сервера
app.get("/api/health", (req, res) => {
  res.json({ status: "OK" });
});

// Вхід адміністратора
app.post("/api/auth/login", wrap(async (req, res) => {
  const { email, password } = z.object({
    email: z.string().email(),
    password: z.string().min(1)
  }).parse(req.body);

  const user = await db.user.findUnique({
    where: { email }
  });

  if (!user ||
      !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({
      error: "Неправильний email або пароль"
    });
  }

  const token = jwt.sign(
    { id: user.id, email: user.email },
    SECRET,
    { expiresIn: "8h" }
  );

  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email
    }
  });
}));

// Захист API
function auth(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ")
      ? header.slice(7)
      : "";

    if (!token) {
      return res.status(401).json({
        error: "Авторизація обов'язкова"
      });
    }

    req.user = jwt.verify(token, SECRET);
    next();
  } catch {
    res.status(401).json({
      error: "Недійсний або прострочений токен"
    });
  }
}

app.use("/api", auth);

// КЛІЄНТИ

app.get("/api/clients", wrap(async (req, res) => {
  const clients = await db.client.findMany({
    orderBy: { id: "desc" }
  });
  res.json(clients);
}));

app.post("/api/clients", wrap(async (req, res) => {
  const data = clientSchema.parse(req.body);

  const client = await db.client.create({
    data: {
      name: data.name,
      email: data.email || null,
      phone: data.phone || null
    }
  });

  res.status(201).json(client);
}));

app.put("/api/clients/:id", wrap(async (req, res) => {
  const data = clientSchema.parse(req.body);

  const client = await db.client.update({
    where: { id: id(req) },
    data: {
      name: data.name,
      email: data.email || null,
      phone: data.phone || null
    }
  });

  res.json(client);
}));

app.delete("/api/clients/:id", wrap(async (req, res) => {
  await db.client.delete({
    where: { id: id(req) }
  });
  res.status(204).end();
}));

// ТОВАРИ

app.get("/api/products", wrap(async (req, res) => {
  const products = await db.product.findMany({
    orderBy: { id: "desc" }
  });
  res.json(json(products));
}));

app.post("/api/products", wrap(async (req, res) => {
  const data = productSchema.parse(req.body);
  const product = await db.product.create({ data });
  res.status(201).json(json(product));
}));

app.put("/api/products/:id", wrap(async (req, res) => {
  const data = productSchema.parse(req.body);

  const product = await db.product.update({
    where: { id: id(req) },
    data
  });

  res.json(json(product));
}));

app.delete("/api/products/:id", wrap(async (req, res) => {
  await db.product.delete({
    where: { id: id(req) }
  });
  res.status(204).end();
}));

// ВИТРАТИ

app.get("/api/expenses", wrap(async (req, res) => {
  const expenses = await db.expense.findMany({
    orderBy: { date: "desc" }
  });
  res.json(json(expenses));
}));

app.post("/api/expenses", wrap(async (req, res) => {
  const data = expenseSchema.parse(req.body);
  const expense = await db.expense.create({ data });
  res.status(201).json(json(expense));
}));

app.delete("/api/expenses/:id", wrap(async (req, res) => {
  await db.expense.delete({
    where: { id: id(req) }
  });
  res.status(204).end();
}));

// ЗАМОВЛЕННЯ

app.get("/api/orders", wrap(async (req, res) => {
  const orders = await db.order.findMany({
    include: {
      client: true,
      items: {
        include: { product: true }
      }
    },
    orderBy: { id: "desc" }
  });

  res.json(json(orders));
}));

app.post("/api/orders", wrap(async (req, res) => {
  const data = orderSchema.parse(req.body);

  const ids = data.items.map(item => item.productId);

  if (new Set(ids).size !== ids.length) {
    return res.status(400).json({
      error: "Не додавайте однаковий товар двічі"
    });
  }

  const order = await db.$transaction(async tx => {
    const client = await tx.client.findUnique({
      where: { id: data.clientId }
    });

    if (!client) {
      throw new Error("Клієнта не знайдено");
    }

    const products = await tx.product.findMany({
      where: { id: { in: ids } }
    });

    if (products.length !== ids.length) {
      throw new Error("Товар не знайдено");
    }

    let total = new Prisma.Decimal(0);
    const items = [];

    for (const item of data.items) {
      const product = products.find(
        p => p.id === item.productId
      );

      const result = await tx.product.updateMany({
        where: {
          id: product.id,
          stock: { gte: item.quantity }
        },
        data: {
          stock: { decrement: item.quantity }
        }
      });

      if (result.count !== 1) {
        throw new Error(
          `Недостатньо товару: ${product.name}`
        );
      }

      total = total.plus(
        product.price.mul(item.quantity)
      );

      items.push({
        productId: product.id,
        quantity: item.quantity,
        price: product.price
      });
    }

    return tx.order.create({
      data: {
        clientId: data.clientId,
        total,
        items: { create: items }
      }
    });
  });

  res.status(201).json(json(order));
}));

// Зміна статусу замовлення
app.patch("/api/orders/:id/status",
  wrap(async (req, res) => {
    const { status } = statusSchema.parse(req.body);

    const order = await db.$transaction(async tx => {
      const current = await tx.order.findUnique({
        where: { id: id(req) },
        include: { items: true }
      });

      if (!current) {
        throw new Error("Замовлення не знайдено");
      }

      if (
        ["COMPLETED", "CANCELLED"].includes(current.status) &&
        current.status !== status
      ) {
        throw new Error(
          "Завершене або скасоване замовлення не змінюється"
        );
      }

      if (
        status === "CANCELLED" &&
        current.status !== "CANCELLED"
      ) {
        for (const item of current.items) {
          await tx.product.update({
            where: { id: item.productId },
            data: {
              stock: { increment: item.quantity }
            }
          });
        }
      }

      return tx.order.update({
        where: { id: current.id },
        data: { status }
      });
    });

    res.json(json(order));
  })
);

// DASHBOARD

app.get("/api/dashboard", wrap(async (req, res) => {
  const [clients, products, orders, expenses] =
    await Promise.all([
      db.client.count(),
      db.product.count(),
      db.order.findMany(),
      db.expense.findMany()
    ]);

  const completed = orders.filter(
    order => order.status === "COMPLETED"
  );

  const revenue = completed.reduce(
    (sum, order) => sum + Number(order.total), 0
  );

  const costs = expenses.reduce(
    (sum, expense) => sum + Number(expense.amount), 0
  );

  const monthly = {};

  for (const order of completed) {
    const month = order.createdAt
      .toISOString().slice(0, 7);

    monthly[month] =
      (monthly[month] || 0) + Number(order.total);
  }

  res.json({
    clients,
    products,
    orders: orders.length,
    revenue,
    expenses: costs,
    profit: revenue - costs,
    monthly: Object.entries(monthly)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, revenue]) => ({
        month,
        revenue
      }))
  });
}));

// Обробка помилок
app.use((err, req, res, next) => {
  console.error(err);

  if (err instanceof ZodError) {
    return res.status(400).json({
      error: "Некоректні дані форми"
    });
  }

  if (err.code === "P2025") {
    return res.status(404).json({
      error: "Запис не знайдено"
    });
  }

  if (err.code === "P2003") {
    return res.status(409).json({
      error: "Запис пов'язаний з іншими даними"
    });
  }

  if (err.code === "P2002") {
    return res.status(409).json({
      error: "Такий запис уже існує"
    });
  }

  const expected = [
    "Клієнта не знайдено",
    "Товар не знайдено",
    "Замовлення не знайдено",
    "Завершене або скасоване замовлення не змінюється"
  ];

  const safe =
    expected.includes(err.message) ||
    err.message.startsWith("Недостатньо товару:");

  res.status(safe ? 400 : 500).json({
    error: safe
      ? err.message
      : "Внутрішня помилка сервера"
  });
});

app.listen(PORT, () => {
  console.log(
    `Сервер запущено: http://localhost:${PORT}`
  );
});
