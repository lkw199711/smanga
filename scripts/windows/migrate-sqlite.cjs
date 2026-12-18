const { createHash, randomUUID } = require('node:crypto')
const { existsSync, mkdirSync, readFileSync, readdirSync, renameSync } = require('node:fs')
const path = require('node:path')
const { DatabaseSync } = require('node:sqlite')

function readHistory(db, migrations, deployed) {
  const schema = db.prepare("SELECT name FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*'").all()
  const applied = new Set()
  if (schema.some(({ name }) => name === '_prisma_migrations')) {
    const history = db.prepare(`
      SELECT migration_name, finished_at FROM _prisma_migrations WHERE rolled_back_at IS NULL
    `).all()
    for (const { migration_name: name, finished_at: finishedAt } of history) {
      if (finishedAt === null) throw new Error(`发现未完成的数据库迁移：${name}`)
      if (!migrations.includes(name)) {
        throw new Error(`安装包缺少已执行的迁移：${name}。请检查是否安装了旧版本。`)
      }
      applied.add(name)
    }
  }
  if (!applied.size && (deployed || schema.some(({ name }) => name !== '_prisma_migrations'))) {
    throw new Error('已有数据库缺少可用的迁移记录，无法确认从哪个版本开始升级。')
  }
  if (migrations.slice(0, applied.size).some((name) => !applied.has(name))) {
    throw new Error('数据库迁移记录不连续，无法安全升级。')
  }
  return applied.size
}

function migrateSqlite({ database, migrationsDir, backupDir, deployed }) {
  const migrations = readdirSync(migrationsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
  if (!migrations.length) throw new Error('安装包没有 SQLite 迁移脚本。')
  if (!existsSync(database) && deployed) throw new Error(`找不到已有数据库：${database}`)

  mkdirSync(path.dirname(database), { recursive: true })
  const db = new DatabaseSync(database, { enableForeignKeyConstraints: false })
  try {
    db.exec('PRAGMA busy_timeout=5000')
    const applied = readHistory(db, migrations, deployed)
    const pending = migrations.slice(applied)
    if (!pending.length) return

    let backup
    if (applied) {
      mkdirSync(backupDir, { recursive: true })
      const timestamp = new Date().toISOString().replaceAll(':', '-')
      backup = path.join(backupDir, `smanga-${timestamp}-${randomUUID()}.db`)
      // Include committed changes from a WAL in the backup.
      const stagingFile = `${backup}.partial`
      db.prepare('VACUUM INTO ?').run(stagingFile)
      renameSync(stagingFile, backup)
      console.log(`[migration] SQLite backup: ${backup}`)
    }

    let currentMigration
    try {
      db.exec('BEGIN IMMEDIATE')
      if (readHistory(db, migrations, deployed) !== applied) {
        throw new Error('数据库迁移记录已更新，请重新启动 Smanga。')
      }
      db.exec(`
        CREATE TABLE IF NOT EXISTS _prisma_migrations (
          id TEXT NOT NULL PRIMARY KEY,
          checksum TEXT NOT NULL,
          finished_at DATETIME,
          migration_name TEXT NOT NULL,
          logs TEXT,
          rolled_back_at DATETIME,
          started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          applied_steps_count INTEGER NOT NULL DEFAULT 0
        );
      `)
      const record = db.prepare(`
        INSERT INTO _prisma_migrations (id, checksum, migration_name, finished_at, applied_steps_count)
        VALUES (?, ?, ?, CURRENT_TIMESTAMP, 1)
      `)
      // Existing scripts rebuild tables with foreign keys disabled. Check the final schema
      // once all scripts have finished, before committing both the schema and its history.
      for (const name of pending) {
        currentMigration = name
        const sql = readFileSync(path.join(migrationsDir, name, 'migration.sql'))
        db.exec(sql.toString('utf8').replace(/^\uFEFF/, ''))
        record.run(randomUUID(), createHash('sha256').update(sql).digest('hex'), name)
      }
      currentMigration = undefined
      const violation = db.prepare('PRAGMA foreign_key_check').get()
      if (violation) throw new Error(`表 ${violation.table} 的外键检查失败`)
      db.exec('COMMIT')
      console.log(`[migration] SQLite applied ${pending.length} migration(s)`)
    } catch (error) {
      if (db.isTransaction) db.exec('ROLLBACK')
      const location = backup ? `\n数据库备份：${backup}` : ''
      throw new Error(
        `SQLite 迁移失败${currentMigration ? `（${currentMigration}）` : ''}：${error.message}${location}`
      )
    }
  } finally {
    db.close()
  }
}

if (require.main === module) {
  const rootDir = process.cwd()
  try {
    const config = JSON.parse(readFileSync(path.join(rootDir, 'data', 'config', 'smanga.json'), 'utf8'))
    migrateSqlite({
      database: path.join(rootDir, 'data', 'db', 'smanga.db'),
      migrationsDir: path.join(rootDir, 'prisma', 'sqlite', 'migrations'),
      backupDir: path.join(rootDir, 'data', 'backups', 'sqlite'),
      deployed: config.sql.deploy === true,
    })
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}

module.exports = { migrateSqlite }
