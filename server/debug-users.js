const { initDb } = require('./database');

async function debugData() {
    const db = await initDb();
    const users = await db.all("SELECT id, email, family_name, family_code FROM Users");
    console.log(JSON.stringify(users, null, 2));
    process.exit(0);
}

debugData();
