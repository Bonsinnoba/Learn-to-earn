const { initDb } = require('./database');
const crypto = require('crypto');

async function fixMissingCodes() {
    const db = await initDb();
    const users = await db.all("SELECT id, email FROM Users WHERE family_code IS NULL");
    
    console.log(`Fixing ${users.length} users...`);

    for (const user of users) {
        const initials = user.email.slice(0, 2).toUpperCase();
        let familyCode;
        let isUnique = false;
        
        while (!isUnique) {
            familyCode = initials + crypto.randomBytes(3).toString('hex').toUpperCase();
            const existing = await db.get('SELECT id FROM Users WHERE family_code = ?', [familyCode]);
            if (!existing) isUnique = true;
        }

        const familyName = user.email.split('@')[0];
        await db.run("UPDATE Users SET family_code = ?, family_name = ? WHERE id = ?", [familyCode, familyName, user.id]);
        console.log(`Fixed user ${user.id} (${user.email}) -> Code: ${familyCode}, Name: ${familyName}`);
    }

    console.log('Data fix complete!');
    process.exit(0);
}

fixMissingCodes();
