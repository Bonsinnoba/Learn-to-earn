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
            age INTEGER DEFAULT 0,
            total_coins INTEGER DEFAULT 0,
            avatar_url TEXT,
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

        CREATE TABLE IF NOT EXISTS LearningMaterials (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            parent_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            description TEXT,
            type TEXT NOT NULL, -- 'exam', 'study', 'task'
            url TEXT,
            price INTEGER DEFAULT 0,
            min_age INTEGER DEFAULT 0,
            max_age INTEGER DEFAULT 18,
            tags TEXT,
            is_purchased INTEGER DEFAULT 0,
            content_version INTEGER DEFAULT 1,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (parent_id) REFERENCES Users(id)
        );

        CREATE TABLE IF NOT EXISTS LearningProgress (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            child_id INTEGER NOT NULL,
            material_id INTEGER NOT NULL,
            status TEXT DEFAULT 'pending', -- 'pending', 'completed'
            completed_at TEXT,
            FOREIGN KEY (child_id) REFERENCES Children(id),
            FOREIGN KEY (material_id) REFERENCES LearningMaterials(id)
        );

        CREATE TABLE IF NOT EXISTS Evaluations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            parent_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            description TEXT,
            duration_minutes INTEGER DEFAULT 30,
            reward_coins INTEGER DEFAULT 0,
            min_age INTEGER DEFAULT 0,
            max_age INTEGER DEFAULT 18,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (parent_id) REFERENCES Users(id)
        );

        CREATE TABLE IF NOT EXISTS EvaluationQuestions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            evaluation_id INTEGER NOT NULL,
            question_text TEXT NOT NULL,
            options TEXT, -- JSON string for multiple choice
            correct_answer TEXT,
            type TEXT DEFAULT 'multiple-choice', -- 'multiple-choice' or 'text'
            FOREIGN KEY (evaluation_id) REFERENCES Evaluations(id)
        );

        CREATE TABLE IF NOT EXISTS EvaluationSubmissions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            child_id INTEGER NOT NULL,
            evaluation_id INTEGER NOT NULL,
            answers TEXT NOT NULL, -- JSON string of answers
            score INTEGER,
            time_spent_seconds INTEGER,
            status TEXT DEFAULT 'pending', -- 'pending', 'approved', 'rejected'
            submitted_at TEXT DEFAULT CURRENT_TIMESTAMP,
            parent_notes TEXT,
            FOREIGN KEY (child_id) REFERENCES Children(id),
            FOREIGN KEY (evaluation_id) REFERENCES Evaluations(id)
        );

        CREATE TABLE IF NOT EXISTS PurchaseRequests (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            child_id INTEGER NOT NULL,
            material_id INTEGER NOT NULL,
            status TEXT DEFAULT 'pending', -- 'pending', 'approved', 'rejected'
            requested_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (child_id) REFERENCES Children(id),
            FOREIGN KEY (material_id) REFERENCES LearningMaterials(id)
        );
    `);

    // Migration: Add columns to existing tables if they don't exist
    const columns = [
        { table: 'Children', column: 'age', type: 'INTEGER DEFAULT 0' },
        { table: 'LearningMaterials', column: 'min_age', type: 'INTEGER DEFAULT 0' },
        { table: 'LearningMaterials', column: 'max_age', type: 'INTEGER DEFAULT 18' },
        { table: 'Evaluations', column: 'min_age', type: 'INTEGER DEFAULT 0' },
        { table: 'Evaluations', column: 'max_age', type: 'INTEGER DEFAULT 18' }
    ];

    for (const col of columns) {
        try {
            await db.exec(`ALTER TABLE ${col.table} ADD COLUMN ${col.column} ${col.type}`);
        } catch (e) {
            // Column may already exist
        }
    }

    return db;
}

module.exports = { initDb };
