const sqlite3 = require('sqlite3');
const { open } = require('sqlite');
const path = require('path');

async function initDb() {
    const db = await open({
        filename: path.join(__dirname, 'database.sqlite'),
        driver: sqlite3.Database
    });

    await db.exec(`
        CREATE TABLE IF NOT EXISTS Users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            family_name TEXT,
            family_code TEXT UNIQUE,
            role TEXT DEFAULT 'parent'
        );

        CREATE TABLE IF NOT EXISTS Children (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            parent_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            pin TEXT NOT NULL,
            total_coins INTEGER DEFAULT 0,
            FOREIGN KEY (parent_id) REFERENCES Users(id)
        );

        CREATE TABLE IF NOT EXISTS Tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            child_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            description TEXT,
            coins INTEGER NOT NULL,
            status TEXT DEFAULT 'pending',
            date TEXT NOT NULL,
            FOREIGN KEY (child_id) REFERENCES Children(id)
        );

        CREATE TABLE IF NOT EXISTS Rewards (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            parent_id INTEGER,
            title TEXT,
            coin_cost INTEGER,
            image_url TEXT,
            FOREIGN KEY(parent_id) REFERENCES Users(id)
        );

        CREATE TABLE IF NOT EXISTS RedemptionRequests (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            child_id INTEGER NOT NULL,
            reward_id INTEGER NOT NULL,
            status TEXT DEFAULT 'pending',
            date TEXT NOT NULL,
            FOREIGN KEY (child_id) REFERENCES Children(id),
            FOREIGN KEY (reward_id) REFERENCES Rewards(id)
        );

        CREATE TABLE IF NOT EXISTS CoinLedger (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            child_id INTEGER NOT NULL,
            amount INTEGER NOT NULL,
            type TEXT NOT NULL, -- 'earned' or 'redeemed'
            date TEXT NOT NULL,
            description TEXT,
            FOREIGN KEY (child_id) REFERENCES Children(id)
        );
    `);

    return db;
}

module.exports = { initDb };
