const { initDb } = require('./database');
const crypto = require('crypto');

async function migrate() {
    const db = await initDb();
    
    console.log('Starting migration...');

    try {
        await db.run('ALTER TABLE Users ADD COLUMN family_name TEXT');
        console.log('Added family_name column');
    } catch (e) {
        console.log('family_name column might already exist');
    }

    try {
        await db.run('ALTER TABLE Users ADD COLUMN family_code TEXT');
        console.log('Added family_code column');
    } catch (e) {
        console.log('family_code column might already exist');
    }

    try {
        await db.run('ALTER TABLE Children ADD COLUMN avatar_url TEXT');
        console.log('Added avatar_url column to Children');
    } catch (e) {
        console.log('avatar_url column might already exist');
    }

    try {
        await db.run('CREATE UNIQUE INDEX idx_family_code ON Users(family_code)');
        console.log('Added unique index on family_code');
    } catch (e) {
        console.log('Index might already exist');
    }

    // Backfill codes for existing parents who don't have one
    const parents = await db.all('SELECT id, email FROM Users WHERE family_code IS NULL');
    console.log(`Backfilling codes for ${parents.length} users...`);

    for (const parent of parents) {
        const initials = parent.email.slice(0, 2).toUpperCase();
        let familyCode;
        let isUnique = false;
        
        while (!isUnique) {
            familyCode = initials + crypto.randomBytes(3).toString('hex').toUpperCase();
            const existing = await db.get('SELECT id FROM Users WHERE family_code = ?', [familyCode]);
            if (!existing) isUnique = true;
        }

        await db.run('UPDATE Users SET family_code = ?, family_name = ? WHERE id = ?', 
            [familyCode, parent.email.split('@')[0], parent.id]);
        console.log(`Updated user ${parent.id} with code ${familyCode}`);
    }

    console.log('Migration complete!');
    process.exit(0);
}

migrate();
