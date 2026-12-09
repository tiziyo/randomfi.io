import initSqlJs, { Database } from "sql.js";
import * as fs from "fs";
import * as path from "path";

export class RandomfiDatabase {
  public db!: Database;
  private dbPath: string;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
  }

  async init(roundDurationSeconds: number): Promise<void> {
    const wasmDir = __dirname;
    const SQL = await initSqlJs({
      locateFile: (file: string) => path.join(wasmDir, file),
    });

    const dir = path.dirname(this.dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    if (fs.existsSync(this.dbPath)) {
      const fileBuffer = fs.readFileSync(this.dbPath);
      this.db = new SQL.Database(fileBuffer);
    } else {
      this.db = new SQL.Database();
    }

    this.createSchema();
    this.ensureInitialRound(roundDurationSeconds);
    this.persist();
  }

  private createSchema(): void {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS users (
        wallet_address TEXT PRIMARY KEY,
        db_balance REAL NOT NULL DEFAULT 0,
        last_faucet_at INTEGER NOT NULL DEFAULT 0,
        current_streak INTEGER NOT NULL DEFAULT 0,
        best_streak INTEGER NOT NULL DEFAULT 0,
        last_played_round INTEGER NOT NULL DEFAULT 0,
        total_wins INTEGER NOT NULL DEFAULT 0,
        auth_nonce TEXT,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS rounds (
        round_id INTEGER PRIMARY KEY AUTOINCREMENT,
        start_time INTEGER NOT NULL,
        end_time INTEGER NOT NULL,
        total_pool REAL NOT NULL DEFAULT 0,
        rolled_in REAL NOT NULL DEFAULT 0,
        total_participants INTEGER NOT NULL DEFAULT 0,
        total_winning_weight INTEGER NOT NULL DEFAULT 0,
        winning_number INTEGER NOT NULL DEFAULT 0,
        resolved INTEGER NOT NULL DEFAULT 0,
        rolled_over INTEGER NOT NULL DEFAULT 0,
        resolver TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        round_id INTEGER NOT NULL,
        wallet_address TEXT NOT NULL,
        guess INTEGER NOT NULL,
        tier INTEGER NOT NULL,
        claimed INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        UNIQUE(round_id, wallet_address)
      );

      CREATE TABLE IF NOT EXISTS withdrawals (
        nonce INTEGER PRIMARY KEY AUTOINCREMENT,
        wallet_address TEXT NOT NULL,
        amount REAL NOT NULL,
        amount_wei TEXT NOT NULL,
        deadline INTEGER NOT NULL,
        signature TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'PENDING',
        tx_hash TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
      );
    `);
  }

  private ensureInitialRound(roundDurationSeconds: number): void {
    const res = this.queryOne<{ cnt: number }>("SELECT COUNT(*) as cnt FROM rounds");
    if (!res || res.cnt === 0) {
      const now = Math.floor(Date.now() / 1000);
      this.run(
        `INSERT INTO rounds (start_time, end_time, total_pool, rolled_in) VALUES (?, ?, 0, 0)`,
        [now, now + roundDurationSeconds]
      );
    }
  }

  public queryAll<T = Record<string, unknown>>(sql: string, params: unknown[] = []): T[] {
    const stmt = this.db.prepare(sql);
    stmt.bind(params as (string | number | Uint8Array | null)[]);
    const rows: T[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as T);
    }
    stmt.free();
    return rows;
  }

  public queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): T | null {
    const rows = this.queryAll<T>(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  public run(sql: string, params: unknown[] = []): void {
    const stmt = this.db.prepare(sql);
    stmt.run(params as (string | number | Uint8Array | null)[]);
    stmt.free();
  }

  public lastInsertRowId(): number {
    const row = this.queryOne<{ id: number }>("SELECT last_insert_rowid() as id");
    return row ? Number(row.id) : 0;
  }

  public persist(): void {
    const data = this.db.export();
    const buffer = Buffer.from(data);
    const tmpPath = `${this.dbPath}.tmp`;
    fs.writeFileSync(tmpPath, buffer);
    fs.renameSync(tmpPath, this.dbPath);
  }
}
