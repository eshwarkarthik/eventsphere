const sqlite3 = require('sqlite3')
const {open} = require('sqlite')
const path = require('path')
const fs = require('fs')

const dbPath = path.join(__dirname, 'database.db')
const schemaPath = path.join(
  __dirname,
  'database',
  'schema.sql',
)

let db = null

const initializeDB = async () => {
  try {
    db = await open({
      filename: dbPath,
      driver: sqlite3.Database,
    })

    console.log('Database Connected')

    const schema = fs.readFileSync(
      schemaPath,
      'utf8',
    )

    await db.exec(schema)

    console.log('Tables Created')

    return db
  } catch (error) {
    console.log(`DB Error: ${error.message}`)
    process.exit(1)
  }
}

module.exports = {initializeDB}

