
import { useEffect, useState } from "react";
import {
  LayoutDashboard, Users, Package,
  ShoppingCart, Wallet, LogOut
} from "lucide-react";
import {
  ResponsiveContainer, BarChart, Bar,
  XAxis, YAxis, Tooltip
} from "recharts";

const API = import.meta.env.VITE_API_URL;

const currency = value =>
  Number(value || 0).toLocaleString("uk-UA", {
    style: "currency",
    currency: "UAH"
  });

const statusNames = {
  NEW: "Нове",
  PROCESSING: "В обробці",
  COMPLETED: "Завершено",
  CANCELLED: "Скасовано"
};

const menu = [
  { id: "dashboard", title: "Головна", icon: LayoutDashboard },
  { id: "clients", title: "Клієнти", icon: Users },
  { id: "products", title: "Товари", icon: Package },
  { id: "orders", title: "Замовлення", icon: ShoppingCart },
  { id: "expenses", title: "Витрати", icon: Wallet }
];

function App() {
  const [token, setToken] = useState(
    sessionStorage.getItem("token") || ""
  );
  const [page, setPage] = useState("dashboard");
  const [data, setData] = useState({});
  const [error, setError] = useState("");

  async function request(path, method = "GET", body) {
    const response = await fetch(API + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? {
          Authorization: `Bearer ${token}`
        } : {})
      },
      ...(body !== undefined
        ? { body: JSON.stringify(body) }
        : {})
    });

    const result = response.status === 204
      ? null
      : await response.json();

    if (!response.ok) {
      if (response.status === 401) {
        sessionStorage.removeItem("token");
        setToken("");
      }

      throw new Error(
        result?.error || "Помилка сервера"
      );
    }

    return result;
  }

  async function load() {
    if (!token) return;

    try {
      const keys = [
        "dashboard", "clients", "products",
        "orders", "expenses"
      ];

      const values = await Promise.all(
        keys.map(key => request("/" + key))
      );

      setData(Object.fromEntries(
        keys.map((key, i) => [key, values[i]])
      ));
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, [token]);

  async function save(path, method, body) {
    try {
      await request(path, method, body);
      await load();
      setError("");
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    }
  }

  function logout() {
    sessionStorage.removeItem("token");
    setToken("");
    setData({});
  }

  if (!token) {
    return <Login onLogin={value => {
      sessionStorage.setItem("token", value);
      setToken(value);
    }} />;
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <h2>BusinessManager</h2>
          <p>Управління бізнесом</p>
        </div>

        <nav>
          {menu.map(item => {
            const Icon = item.icon;

            return (
              <button
                key={item.id}
                className={
                  page === item.id ? "active" : ""
                }
                onClick={() => setPage(item.id)}
              >
                <Icon size={19} />
                {item.title}
              </button>
            );
          })}
        </nav>

        <button className="logout" onClick={logout}>
          <LogOut size={18} />
          Вийти
        </button>
      </aside>

      <main className="content">
        <header className="topbar">
          <div>
            <h1>
              {menu.find(m => m.id === page)?.title}
            </h1>
            <p>Панель управління підприємством</p>
          </div>
          <div className="avatar">A</div>
        </header>

        {error && (
          <div className="error">{error}</div>
        )}

        {page === "dashboard" && (
          <Dashboard stats={data.dashboard || {}} />
        )}

        {page === "clients" && (
          <Clients
            rows={data.clients || []}
            save={save}
          />
        )}

        {page === "products" && (
          <Products
            rows={data.products || []}
            save={save}
          />
        )}

        {page === "orders" && (
          <Orders
            rows={data.orders || []}
            clients={data.clients || []}
            products={data.products || []}
            save={save}
          />
        )}

        {page === "expenses" && (
          <Expenses
            rows={data.expenses || []}
            save={save}
          />
        )}
      </main>
    </div>
  );
}

// СТОРІНКА ВХОДУ
function Login({ onLogin }) {
  const [email, setEmail] =
    useState("admin@example.com");
  const [password, setPassword] =
    useState("Admin12345!");
  const [error, setError] = useState("");

  async function login(event) {
    event.preventDefault();

    try {
      const response = await fetch(
        API + "/auth/login",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ email, password })
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error);
      }

      onLogin(result.token);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={login}>
        <div className="login-logo">BM</div>
        <h1>BusinessManager</h1>
        <p>Вхід до системи управління бізнесом</p>

        {error && (
          <div className="error">{error}</div>
        )}

        <label>Email</label>
        <input
          type="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          required
        />

        <label>Пароль</label>
        <input
          type="password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          required
        />

        <button className="primary">
          Увійти в систему
        </button>
      </form>
    </div>
  );
}

// DASHBOARD
function Dashboard({ stats }) {
  const cards = [
    ["Дохід", currency(stats.revenue)],
    ["Витрати", currency(stats.expenses)],
    ["Прибуток", currency(stats.profit)],
    ["Замовлення", stats.orders || 0]
  ];

  return (
    <>
      <div className="cards">
        {cards.map(([title, value]) => (
          <div className="card" key={title}>
            <p>{title}</p>
            <h2>{value}</h2>
          </div>
        ))}
      </div>

      <div className="panel">
        <h2>Аналітика доходів</h2>

        <div className="chart">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stats.monthly || []}>
              <XAxis dataKey="month" />
              <YAxis />
              <Tooltip />
              <Bar
                dataKey="revenue"
                fill="#526ee8"
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="panel">
        <h2>Загальна статистика</h2>
        <p>Кількість клієнтів: {stats.clients || 0}</p>
        <p>Кількість товарів: {stats.products || 0}</p>
        <p>Кількість замовлень: {stats.orders || 0}</p>
      </div>
    </>
  );
}

// УНІВЕРСАЛЬНА ТАБЛИЦЯ
function Table({ headers, rows }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {headers.map(h => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>

        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={headers.length}>
                Немає записів
              </td>
            </tr>
          ) : (
            rows.map((row, index) => (
              <tr key={index}>
                {row.map((cell, i) => (
                  <td key={i}>{cell}</td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

// КЛІЄНТИ
function Clients({ rows, save }) {
  const empty = {
    name: "", email: "", phone: ""
  };

  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState(null);
  const [search, setSearch] = useState("");

  async function submit(e) {
    e.preventDefault();

    const ok = await save(
      editing ? `/clients/${editing}` : "/clients",
      editing ? "PUT" : "POST",
      form
    );

    if (ok) {
      setForm(empty);
      setEditing(null);
    }
  }

  const filtered = rows.filter(c =>
    [c.name, c.email, c.phone]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <div className="panel">
      <h2>База клієнтів</h2>

      <form className="form" onSubmit={submit}>
        <input
          placeholder="Ім'я або компанія"
          value={form.name}
          onChange={e => setForm({
            ...form, name: e.target.value
          })}
          required
        />

        <input
          type="email"
          placeholder="Email"
          value={form.email}
          onChange={e => setForm({
            ...form, email: e.target.value
          })}
        />

        <input
          placeholder="Телефон"
          value={form.phone}
          onChange={e => setForm({
            ...form, phone: e.target.value
          })}
        />

        <button className="primary">
          {editing ? "Зберегти" : "Додати"}
        </button>
      </form>

      <input
        className="search"
        placeholder="Пошук клієнта..."
        value={search}
        onChange={e => setSearch(e.target.value)}
      />

      <Table
        headers={[
          "Клієнт", "Email", "Телефон", "Дії"
        ]}
        rows={filtered.map(c => [
          c.name,
          c.email || "—",
          c.phone || "—",
          <div className="actions">
            <button onClick={() => {
              setEditing(c.id);
              setForm({
                name: c.name,
                email: c.email || "",
                phone: c.phone || ""
              });
            }}>
              Змінити
            </button>

            <button
              className="danger"
              onClick={() => {
                if (confirm("Видалити клієнта?")) {
                  save(`/clients/${c.id}`, "DELETE");
                }
              }}
            >
              Видалити
            </button>
          </div>
        ])}
      />
    </div>
  );
}

// ТОВАРИ
function Products({ rows, save }) {
  const empty = {
    name: "", price: "", stock: 0
  };

  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState(null);
  const [search, setSearch] = useState("");

  async function submit(e) {
    e.preventDefault();

    const ok = await save(
      editing ? `/products/${editing}` : "/products",
      editing ? "PUT" : "POST",
      {
        name: form.name,
        price: Number(form.price),
        stock: Number(form.stock)
      }
    );

    if (ok) {
      setForm(empty);
      setEditing(null);
    }
  }

  return (
    <div className="panel">
      <h2>Каталог товарів</h2>

      <form className="form" onSubmit={submit}>
        <input
          placeholder="Назва товару"
          value={form.name}
          onChange={e => setForm({
            ...form, name: e.target.value
          })}
          required
        />

        <input
          type="number"
          min="0"
          step="0.01"
          placeholder="Ціна"
          value={form.price}
          onChange={e => setForm({
            ...form, price: e.target.value
          })}
          required
        />

        <input
          type="number"
          min="0"
          placeholder="Кількість"
          value={form.stock}
          onChange={e => setForm({
            ...form, stock: e.target.value
          })}
          required
        />

        <button className="primary">
          {editing ? "Зберегти" : "Додати"}
        </button>
      </form>

      <input
        className="search"
        placeholder="Пошук товару..."
        value={search}
        onChange={e => setSearch(e.target.value)}
      />

      <Table
        headers={[
          "Назва", "Ціна", "Залишок", "Дії"
        ]}
        rows={rows
          .filter(p => p.name.toLowerCase()
            .includes(search.toLowerCase()))
          .map(p => [
            p.name,
            currency(p.price),
            p.stock,
            <div className="actions">
              <button onClick={() => {
                setEditing(p.id);
                setForm({
                  name: p.name,
                  price: p.price,
                  stock: p.stock
                });
              }}>
                Змінити
              </button>

              <button
                className="danger"
                onClick={() => {
                  if (confirm("Видалити товар?")) {
                    save(`/products/${p.id}`, "DELETE");
                  }
                }}
              >
                Видалити
              </button>
            </div>
          ])}
      />
    </div>
  );
}

// ЗАМОВЛЕННЯ
function Orders({ rows, clients, products, save }) {
  const [clientId, setClientId] = useState("");
  const [items, setItems] = useState([
    { productId: "", quantity: 1 }
  ]);

  function updateItem(index, field, value) {
    setItems(items.map((item, i) =>
      i === index
        ? { ...item, [field]: value }
        : item
    ));
  }

  async function submit(e) {
    e.preventDefault();

    const ok = await save("/orders", "POST", {
      clientId: Number(clientId),
      items: items.map(item => ({
        productId: Number(item.productId),
        quantity: Number(item.quantity)
      }))
    });

    if (ok) {
      setClientId("");
      setItems([{ productId: "", quantity: 1 }]);
    }
  }

  const total = items.reduce((sum, item) => {
    const product = products.find(
      p => p.id === Number(item.productId)
    );

    return sum +
      Number(product?.price || 0) *
      Number(item.quantity || 0);
  }, 0);

  return (
    <div className="panel">
      <h2>Створення замовлення</h2>

      <form className="form" onSubmit={submit}>
        <select
          value={clientId}
          onChange={e => setClientId(e.target.value)}
          required
        >
          <option value="">Оберіть клієнта</option>
          {clients.map(c => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        {items.map((item, index) => (
          <div className="order-item" key={index}>
            <select
              value={item.productId}
              onChange={e => updateItem(
                index, "productId", e.target.value
              )}
              required
            >
              <option value="">Оберіть товар</option>
              {products.map(p => (
                <option key={p.id} value={p.id}>
                  {p.name} — {currency(p.price)}
                </option>
              ))}
            </select>

            <input
              type="number"
              min="1"
              value={item.quantity}
              onChange={e => updateItem(
                index, "quantity", e.target.value
              )}
              required
            />

            <button
              type="button"
              disabled={items.length === 1}
              onClick={() => setItems(
                items.filter((_, i) => i !== index)
              )}
            >
              ×
            </button>
          </div>
        ))}

        <button
          type="button"
          onClick={() => setItems([
            ...items,
            { productId: "", quantity: 1 }
          ])}
        >
          + Додати товар
        </button>

        <strong>Разом: {currency(total)}</strong>

        <button className="primary">
          Створити замовлення
        </button>
      </form>

      <h2>Список замовлень</h2>

      <Table
        headers={[
          "№", "Клієнт", "Товари",
          "Сума", "Статус"
        ]}
        rows={rows.map(order => [
          order.id,
          order.client.name,
          order.items.map(item =>
            `${item.product.name} × ${item.quantity}`
          ).join(", "),
          currency(order.total),
          <select
            value={order.status}
            disabled={[
              "COMPLETED", "CANCELLED"
            ].includes(order.status)}
            onChange={e => save(
              `/orders/${order.id}/status`,
              "PATCH",
              { status: e.target.value }
            )}
          >
            {Object.entries(statusNames).map(
              ([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              )
            )}
          </select>
        ])}
      />
    </div>
  );
}

// ВИТРАТИ
function Expenses({ rows, save }) {
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");

  async function submit(e) {
    e.preventDefault();

    const ok = await save("/expenses", "POST", {
      title,
      amount: Number(amount)
    });

    if (ok) {
      setTitle("");
      setAmount("");
    }
  }

  return (
    <div className="panel">
      <h2>Облік витрат</h2>

      <form className="form" onSubmit={submit}>
        <input
          placeholder="Назва витрати"
          value={title}
          onChange={e => setTitle(e.target.value)}
          required
        />

        <input
          type="number"
          min="0"
          step="0.01"
          placeholder="Сума"
          value={amount}
          onChange={e => setAmount(e.target.value)}
          required
        />

        <button className="primary">
          Додати витрату
        </button>
      </form>

      <Table
        headers={["Назва", "Дата", "Сума", "Дії"]}
        rows={rows.map(expense => [
          expense.title,
          new Date(expense.date)
            .toLocaleDateString("uk-UA"),
          currency(expense.amount),
          <button
            className="danger"
            onClick={() => {
              if (confirm("Видалити витрату?")) {
                save(
                  `/expenses/${expense.id}`,
                  "DELETE"
                );
              }
            }}
          >
            Видалити
          </button>
        ])}
      />
    </div>
  );
}

export default App;
