import { DurableObject } from "cloudflare:workers";

const DEFAULT_CATS = [
  ["طعام وشرب", "expense", "#ef7d3c", "food"],
  ["مواصلات", "expense", "#3b82c4", "car"],
  ["فواتير ومرافق", "expense", "#8b5cf6", "receipt"],
  ["سكن وإيجار", "expense", "#0f766e", "home"],
  ["صحة", "expense", "#e11d48", "health"],
  ["تعليم", "expense", "#0891b2", "book"],
  ["ترفيه", "expense", "#d97706", "film"],
  ["ملابس", "expense", "#be185d", "shirt"],
  ["إنترنت وموبايل", "expense", "#4f46e5", "signal"],
  ["أخرى", "expense", "#64748b", "box"],
  ["مرتب", "income", "#12805c", "briefcase"],
  ["عمل حر", "income", "#0d9488", "code"],
  ["هدية أو دعم", "income", "#7c3aed", "gift"],
  ["دخل آخر", "income", "#475569", "plus"],
];

export class Ledger extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx = ctx;
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, name TEXT, phone TEXT UNIQUE, salt TEXT, hash TEXT, created_at TEXT)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS tx (
      id TEXT PRIMARY KEY, user_id TEXT, type TEXT, amount REAL, cat TEXT, date TEXT, note TEXT, method TEXT, created_at TEXT)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS cats (
      id TEXT PRIMARY KEY, user_id TEXT, name TEXT, type TEXT, color TEXT, icon TEXT, created_at TEXT)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS budgets (
      user_id TEXT, month TEXT, amount REAL, PRIMARY KEY (user_id, month))`);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS tx_user ON tx(user_id, date)`);
  }

  async createUser({ id, name, phone, salt, hash }) {
    try {
      this.sql.exec("INSERT INTO users (id,name,phone,salt,hash,created_at) VALUES (?,?,?,?,?,?)",
        id, name, phone, salt, hash, new Date().toISOString());
    } catch (e) {
      return { error: "الرقم ده مسجل قبل كده" };
    }
    return { ok: true };
  }

  async seedCats(userId) {
    const n = [...this.sql.exec("SELECT count(*) AS n FROM cats WHERE user_id = ?", userId)][0].n;
    if (n > 0) return { ok: true, seeded: 0 };
    for (const [name, type, color, icon] of DEFAULT_CATS) {
      const cid = "c" + Math.random().toString(36).slice(2, 9);
      this.sql.exec("INSERT INTO cats (id,user_id,name,type,color,icon,created_at) VALUES (?,?,?,?,?,?,?)",
        cid, userId, name, type, color, icon, new Date().toISOString());
    }
    return { ok: true, seeded: DEFAULT_CATS.length };
  }

  async findUser(phone) {
    const rows = [...this.sql.exec("SELECT id,name,phone,salt,hash FROM users WHERE phone = ?", phone)];
    return rows[0] || null;
  }
  async getUser(id) {
    const rows = [...this.sql.exec("SELECT id,name,phone FROM users WHERE id = ?", id)];
    return rows[0] || null;
  }
  async updatePassword(id, salt, hash) {
    this.sql.exec("UPDATE users SET salt = ?, hash = ? WHERE id = ?", salt, hash, id);
    return { ok: true };
  }

  async snapshot(userId) {
    const tx = [...this.sql.exec(
      "SELECT id,type,amount,cat,date,note,method FROM tx WHERE user_id = ? ORDER BY date DESC, created_at DESC LIMIT 5000", userId)];
    const cats = [...this.sql.exec("SELECT id,name,type,color,icon FROM cats WHERE user_id = ?", userId)];
    const budgets = [...this.sql.exec("SELECT month,amount FROM budgets WHERE user_id = ?", userId)];
    return { transactions: tx, categories: cats, budgets };
  }

  async addTx(userId, t) {
    const n = [...this.sql.exec("SELECT count(*) AS n FROM tx WHERE user_id = ?", userId)][0].n;
    if (n >= 20000) return { error: "عدد الحركات وصل للحد الأقصى" };
    const id = "t" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
    this.sql.exec("INSERT INTO tx (id,user_id,type,amount,cat,date,note,method,created_at) VALUES (?,?,?,?,?,?,?,?,?)",
      id, userId, t.type, t.amount, t.cat, t.date, t.note || "", t.method || "كاش", new Date().toISOString());
    return { id };
  }
  async updateTx(userId, id, t) {
    this.sql.exec("UPDATE tx SET type=?, amount=?, cat=?, date=?, note=?, method=? WHERE id=? AND user_id=?",
      t.type, t.amount, t.cat, t.date, t.note || "", t.method || "كاش", id, userId);
    return { ok: true };
  }
  async deleteTx(userId, id) {
    this.sql.exec("DELETE FROM tx WHERE id=? AND user_id=?", id, userId);
    return { ok: true };
  }
  async addCat(userId, c) {
    const n = [...this.sql.exec("SELECT count(*) AS n FROM cats WHERE user_id = ?", userId)][0].n;
    if (n >= 120) return { error: "عدد التصنيفات وصل للحد الأقصى" };
    const id = "c" + Math.random().toString(36).slice(2, 9);
    this.sql.exec("INSERT INTO cats (id,user_id,name,type,color,icon,created_at) VALUES (?,?,?,?,?,?,?)",
      id, userId, c.name, c.type, c.color || "#64748b", c.icon || "🏷️", new Date().toISOString());
    return { id, ...c };
  }
  async deleteCat(userId, id) {
    this.sql.exec("DELETE FROM cats WHERE id=? AND user_id=?", id, userId);
    return { ok: true };
  }
  async setBudget(userId, month, amount) {
    if (!amount || amount <= 0) this.sql.exec("DELETE FROM budgets WHERE user_id=? AND month=?", userId, month);
    else this.sql.exec("INSERT INTO budgets (user_id,month,amount) VALUES (?,?,?) ON CONFLICT(user_id,month) DO UPDATE SET amount=excluded.amount",
      userId, month, amount);
    return { ok: true };
  }
  async wipe(userId) {
    this.sql.exec("DELETE FROM tx WHERE user_id=?", userId);
    this.sql.exec("DELETE FROM budgets WHERE user_id=?", userId);
    return { ok: true };
  }
}
