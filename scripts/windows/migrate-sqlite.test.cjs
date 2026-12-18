const assert = require('node:assert/strict')
const { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { DatabaseSync } = require('node:sqlite')
const { test } = require('node:test')
const { migrateSqlite } = require('./migrate-sqlite.cjs')

const source = path.resolve(process.env.SMANGA_MIGRATIONS_DIR || '../smanga-adonis/prisma/sqlite/migrations')

function fixture(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'smanga-migrations-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return {
    database: path.join(root, '资料', 'smanga.db'),
    migrationsDir: path.join(root, 'migrations'),
    backupDir: path.join(root, 'backups'),
  }
}

test('updates an old database, preserves records, and creates one usable backup', (t) => {
  const options = fixture(t)
  const names = readdirSync(source, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
  mkdirSync(options.migrationsDir)
  cpSync(path.join(source, names[0]), path.join(options.migrationsDir, names[0]), { recursive: true })
  migrateSqlite(options)

  const original = new DatabaseSync(options.database)
  try {
    original.exec(`
      PRAGMA journal_mode=WAL;
      INSERT INTO user (userId, userName, passWord) VALUES (1, 'reader', 'fixture');
      INSERT INTO media (mediaId, mediaName, mediaType) VALUES (1, 'library', 1);
      INSERT INTO mediaPermisson (userId, mediaId) VALUES (1, 1);
    `)
    migrateSqlite({ ...options, deployed: true, migrationsDir: source })
    migrateSqlite({ ...options, deployed: true, migrationsDir: source })
    assert.equal(original.prepare('SELECT userName FROM user').get().userName, 'reader')
    assert.equal(original.prepare('SELECT mediaName FROM media').get().mediaName, 'library')
    assert.equal(original.prepare('SELECT count(*) AS rows FROM mediaPermisson').get().rows, 1)
    assert.equal(original.prepare('SELECT count(*) AS rows FROM _prisma_migrations').get().rows, names.length)
    assert.equal(original.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
  } finally {
    original.close()
  }

  const backups = readdirSync(options.backupDir)
  assert.equal(backups.length, 1)
  const backup = new DatabaseSync(path.join(options.backupDir, backups[0]), { readOnly: true })
  try {
    assert.equal(backup.prepare('SELECT userName FROM user').get().userName, 'reader')
    assert.equal(backup.prepare('SELECT count(*) AS rows FROM _prisma_migrations').get().rows, 1)
  } finally {
    backup.close()
  }
})

test('rolls back both schema changes and migration records on a failed batch', (t) => {
  const options = fixture(t)
  const initial = path.join(options.migrationsDir, '20200101000000_init')
  const second = path.join(options.migrationsDir, '20200102000000_valid')
  const broken = path.join(options.migrationsDir, '20200103000000_broken')
  mkdirSync(initial, { recursive: true })
  writeFileSync(path.join(initial, 'migration.sql'), 'CREATE TABLE initial (id INTEGER PRIMARY KEY);')
  migrateSqlite(options)

  mkdirSync(second)
  writeFileSync(path.join(second, 'migration.sql'), 'CREATE TABLE second (id INTEGER PRIMARY KEY);')
  mkdirSync(broken)
  writeFileSync(path.join(broken, 'migration.sql'), 'INSERT INTO missing VALUES (1);')
  assert.throws(() => migrateSqlite({ ...options, deployed: true }), /20200103000000_broken/)

  const db = new DatabaseSync(options.database, { readOnly: true })
  try {
    assert.equal(db.prepare("SELECT name FROM sqlite_schema WHERE name = 'second'").get(), undefined)
    assert.equal(db.prepare('SELECT count(*) AS rows FROM _prisma_migrations').get().rows, 1)
  } finally {
    db.close()
  }
})
