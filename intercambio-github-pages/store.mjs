import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
export async function openStore() {
  const { DatabaseSync } = await import('node:sqlite');
  const path = process.env.DATABASE_PATH || './data/intercambio.sqlite';
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path); db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS exchanges (request_hash TEXT PRIMARY KEY, admin_hash TEXT UNIQUE NOT NULL, record TEXT NOT NULL); CREATE TABLE IF NOT EXISTS deliveries (exchange_hash TEXT NOT NULL, participant_index INTEGER NOT NULL, sent INTEGER NOT NULL, PRIMARY KEY(exchange_hash, participant_index));');
  return {
    kind: 'SQLite',
    async recent() { return db.prepare('SELECT record FROM exchanges ORDER BY rowid DESC LIMIT 20').all().map(row => JSON.parse(row.record)); },
    async deliveries(hash) { return db.prepare('SELECT participant_index, sent FROM deliveries WHERE exchange_hash = ?').all(hash).map(row => ({ ...row, sent: Boolean(row.sent) })); },
    async mark(hash, index, sent) { db.prepare('INSERT INTO deliveries VALUES (?, ?, ?) ON CONFLICT(exchange_hash, participant_index) DO UPDATE SET sent=excluded.sent').run(hash, index, Number(sent)); },
    async save(record) {
      db.prepare('INSERT OR IGNORE INTO exchanges VALUES (?, ?, ?)').run(record.request_hash, record.admin_hash, JSON.stringify(record));
      return JSON.parse(db.prepare('SELECT record FROM exchanges WHERE request_hash = ?').get(record.request_hash).record);
    },
    async admin(hash) { const row = db.prepare('SELECT record FROM exchanges WHERE admin_hash = ?').get(hash); return row && JSON.parse(row.record); },
    async participant(hash) {
      const row = db.prepare("SELECT record FROM exchanges WHERE EXISTS (SELECT 1 FROM json_each(json_extract(record, '$.participant_hashes')) WHERE value = ?) LIMIT 1").get(hash);
      return row && JSON.parse(row.record);
    },
    close() { db.close(); }
  };
}
