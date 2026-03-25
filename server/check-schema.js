const { initDb } = require('./database');
const path = require('path');

async function checkSchema() {
    const db = await initDb();
    const tableInfo = await db.all("PRAGMA table_info(Users)");
    console.log(JSON.stringify(tableInfo, null, 2));
    process.exit(0);
}

checkSchema();
