/**
 * Tiny in-memory stand-in for the Supabase query builder, covering only the
 * calls the app makes (select / insert / update + eq / in / or / lte / gte /
 * limit + single / maybeSingle, and embeds like "*, cars(name)").
 * Lets tests assert on real row state and on how many round trips ran.
 */
type Row = Record<string, unknown>;
type Filter = (row: Row) => boolean;
type Result = { data: unknown; error: { message: string } | null };

export type FakeDb = {
  tables: Record<string, Row[]>;
  /** Make the next query on `table` (optionally a given operation) fail. */
  failNext: (table: string, op?: "select" | "insert" | "update") => void;
  /** Every executed query as "table:op", in order (one entry = one round trip). */
  queries: string[];
  client: { from: (table: string) => QueryBuilder };
};

let idCounter = 0;
export function fakeId(): string {
  idCounter += 1;
  return `00000000-0000-4000-8000-${String(idCounter).padStart(12, "0")}`;
}

function parseOr(expr: string): Filter {
  const clauses = expr.split(",").map((part) => {
    const [col, op, ...rest] = part.split(".");
    const value = rest.join(".");
    if (op === "eq") return (r: Row) => String(r[col]) === value;
    if (op === "is" && value === "null") return (r: Row) => r[col] == null;
    throw new Error(`fakeSupabase: unsupported or() clause ${part}`);
  });
  return (row) => clauses.some((c) => c(row));
}

class QueryBuilder implements PromiseLike<Result> {
  private filters: Filter[] = [];
  private op: "select" | "insert" | "update" = "select";
  private payload: Row | null = null;
  private returning = false;
  private mode: "many" | "single" | "maybeSingle" = "many";
  private embeds: string[] = [];
  private max: number | null = null;

  constructor(
    private db: FakeDb,
    private table: string,
    private failures: Map<string, string>
  ) {}

  select(columns = "*") {
    if (this.op !== "select") this.returning = true;
    // "*, cars(name)" embeds the related row through <singular>_id.
    this.embeds = [...columns.matchAll(/(\w+)\(([^)]*)\)/g)].map((m) => m[1]);
    return this;
  }
  insert(row: Row) {
    this.op = "insert";
    this.payload = row;
    return this;
  }
  update(patch: Row) {
    this.op = "update";
    this.payload = patch;
    return this;
  }
  eq(col: string, value: unknown) {
    this.filters.push((r) => r[col] === value);
    return this;
  }
  in(col: string, values: unknown[]) {
    this.filters.push((r) => values.includes(r[col]));
    return this;
  }
  or(expr: string) {
    this.filters.push(parseOr(expr));
    return this;
  }
  lte(col: string, value: string) {
    this.filters.push((r) => String(r[col]) <= value);
    return this;
  }
  gte(col: string, value: string) {
    this.filters.push((r) => String(r[col]) >= value);
    return this;
  }
  order() {
    return this;
  }
  limit(n: number) {
    this.max = n;
    return this;
  }
  single() {
    this.mode = "single";
    return this;
  }
  maybeSingle() {
    this.mode = "maybeSingle";
    return this;
  }

  private withEmbeds(row: Row): Row {
    const out = { ...row };
    for (const rel of this.embeds) {
      const fk = `${rel.replace(/s$/, "")}_id`;
      const related = (this.db.tables[rel] ?? []).find((r) => r.id === row[fk]);
      out[rel] = related ? { ...related } : null;
    }
    return out;
  }

  private run(): Result {
    this.db.queries.push(`${this.table}:${this.op}`);
    for (const key of [`${this.table}:${this.op}`, `${this.table}:*`]) {
      if (this.failures.has(key)) {
        const message = this.failures.get(key)!;
        this.failures.delete(key);
        return { data: null, error: { message } };
      }
    }

    const rows = (this.db.tables[this.table] ??= []);
    const matches = () => rows.filter((r) => this.filters.every((f) => f(r)));
    let out: Row[];

    if (this.op === "insert") {
      const row = { id: fakeId(), created_at: new Date().toISOString(), ...this.payload };
      rows.push(row);
      out = [row];
      if (!this.returning) return { data: null, error: null };
    } else if (this.op === "update") {
      out = matches();
      for (const r of out) Object.assign(r, this.payload);
      if (!this.returning) return { data: null, error: null };
    } else {
      out = matches();
    }

    if (this.max !== null) out = out.slice(0, this.max);
    const copies = out.map((r) => this.withEmbeds(r));
    if (this.mode === "single") {
      return copies.length === 1
        ? { data: copies[0], error: null }
        : { data: null, error: { message: `expected 1 row, got ${copies.length}` } };
    }
    if (this.mode === "maybeSingle") return { data: copies[0] ?? null, error: null };
    return { data: copies, error: null };
  }

  then<T1 = Result, T2 = never>(
    onfulfilled?: ((value: Result) => T1 | PromiseLike<T1>) | null,
    onrejected?: ((reason: unknown) => T2 | PromiseLike<T2>) | null
  ): PromiseLike<T1 | T2> {
    return Promise.resolve(this.run()).then(onfulfilled, onrejected);
  }
}

export function createFakeDb(tables: Record<string, Row[]> = {}): FakeDb {
  const failures = new Map<string, string>();
  const db: FakeDb = {
    tables,
    failNext: (table, op) => failures.set(`${table}:${op ?? "*"}`, "simulated failure"),
    queries: [],
    client: { from: (table: string) => new QueryBuilder(db, table, failures) },
  };
  return db;
}

export const CARS = [
  { id: "civic", name: "Honda Civic", daily_rate_eur: "45.00", image_url: null, active: true },
  { id: "rav4", name: "Toyota RAV4", daily_rate_eur: "65.00", image_url: null, active: true },
  { id: "old", name: "Retired Car", daily_rate_eur: "10.00", image_url: null, active: false },
];
