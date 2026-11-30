export function d1Store(db) {
  const decode = row => row ? JSON.parse(row.record) : undefined;
  return {
    kind: 'D1',
    async recent() { const rows = await db.prepare('SELECT record FROM exchanges ORDER BY rowid DESC LIMIT 20').all(); return rows.results.map(decode); },
    async save(record) {
      await db.prepare('INSERT OR IGNORE INTO exchanges (request_hash, admin_hash, record) VALUES (?, ?, ?)').bind(record.request_hash, record.admin_hash, JSON.stringify(record)).run();
      return decode(await db.prepare('SELECT record FROM exchanges WHERE request_hash = ?').bind(record.request_hash).first());
    },
    async admin(hash) { return decode(await db.prepare('SELECT record FROM exchanges WHERE admin_hash = ?').bind(hash).first()); },
    async participant(hash) {
      return decode(await db.prepare("SELECT record FROM exchanges WHERE EXISTS (SELECT 1 FROM json_each(json_extract(record, '$.participant_hashes')) WHERE value = ?) LIMIT 1").bind(hash).first());
    },
    async deliveries(hash) {
      const rows = await db.prepare('SELECT participant_index, sent FROM deliveries WHERE exchange_hash = ?').bind(hash).all();
      return rows.results.map(row => ({ ...row, sent: Boolean(row.sent) }));
    },
    async mark(hash, index, sent) { await db.prepare('INSERT INTO deliveries (exchange_hash, participant_index, sent) VALUES (?, ?, ?) ON CONFLICT(exchange_hash, participant_index) DO UPDATE SET sent=excluded.sent').bind(hash, index, Number(sent)).run(); },
    close() {}
  };
}
