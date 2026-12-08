import { DatabaseSync } from 'node:sqlite';
export class SqliteNonceStore {
  constructor(filename) {
    this.db = new DatabaseSync(filename);
    this.db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS nonces (client TEXT NOT NULL, nonce TEXT NOT NULL, expires_at INTEGER NOT NULL, PRIMARY KEY(client,nonce)); CREATE INDEX IF NOT EXISTS nonces_expiry ON nonces(expires_at);');
    this.prune = this.db.prepare('DELETE FROM nonces WHERE expires_at <= ?');
    this.insert = this.db.prepare('INSERT OR IGNORE INTO nonces(client,nonce,expires_at) VALUES (?,?,?)');
    this.count = this.db.prepare('SELECT COUNT(*) AS count FROM nonces');
  }
  claim(client, nonce, now) {
    this.prune.run(now);
    if (this.count.get().count >= 100000) throw new Error('NONCE_CAPACITY');
    return this.insert.run(client, nonce, now + 180000).changes === 1;
  }
  close() { this.db.close(); }
}
