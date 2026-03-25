const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { initDb } = require('./database');

const app = express();
const PORT = 5000;
const JWT_SECRET = 'learn-to-earn-secret-key'; // For MVP purposes

app.use(cors());
app.use(bodyParser.json());

// Simple Logger
app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} - ${req.method} ${req.url}`);
    next();
});

let db;

// Initialize Database
initDb().then(database => {
    db = database;
    console.log('Database initialized');
    app.listen(PORT, () => {
        console.log(`Server running on http://localhost:${PORT}`);
    });
});

// Middleware for authentication
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.sendStatus(401);

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.sendStatus(403);
        req.user = user;
        next();
    });
};

// Parent Auth Routes
app.post('/api/parent/signup', async (req, res) => {
    const { email, password, family_name } = req.body;
    const hashedPassword = await bcrypt.hash(password, 10);
    
    // Generate Initials
    const initials = family_name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
    
    let familyCode;
    let isUnique = false;
    
    while (!isUnique) {
        familyCode = initials + crypto.randomBytes(3).toString('hex').toUpperCase(); // 2 initials + 6 random = 8 chars
        const existing = await db.get('SELECT id FROM Users WHERE family_code = ?', [familyCode]);
        if (!existing) isUnique = true;
    }

    try {
        await db.run('INSERT INTO Users (email, password, family_name, family_code) VALUES (?, ?, ?, ?)', [email, hashedPassword, family_name, familyCode]);
        res.status(201).send({ message: 'Parent account created', familyCode });
    } catch (error) {
        res.status(400).send({ error: 'Email already exists' });
    }
});

app.post('/api/parent/login', async (req, res) => {
    const { email, password } = req.body;
    const user = await db.get('SELECT * FROM Users WHERE email = ?', [email]);
    if (!user || !(await bcrypt.compare(password, user.password))) {
        return res.status(401).send({ error: 'Invalid credentials' });
    }
    const token = jwt.sign({ id: user.id, email: user.email, role: user.role, family_code: user.family_code, family_name: user.family_name }, JWT_SECRET);
    res.send({ token, user: { id: user.id, email: user.email, role: user.role, family_code: user.family_code, family_name: user.family_name } });
});

app.get('/api/parent/profile', authenticateToken, async (req, res) => {
    const user = await db.get('SELECT id, email, family_name, family_code, role FROM Users WHERE id = ?', [req.user.id]);
    res.send(user);
});

// Child Management Routes (Parent only)
app.post('/api/parent/children', authenticateToken, async (req, res) => {
    const { name, pin } = req.body;
    try {
        const result = await db.run('INSERT INTO Children (parent_id, name, pin) VALUES (?, ?, ?)', [req.user.id, name, pin]);
        res.status(201).send({ id: result.lastID, name, pin });
    } catch (error) {
        res.status(400).send({ error: 'Failed to create child profile' });
    }
});

app.get('/api/parent/children', authenticateToken, async (req, res) => {
    const children = await db.all('SELECT * FROM Children WHERE parent_id = ?', [req.user.id]);
    res.send(children);
});

// Child Login Route
// Child Login - Family-Based Flow
app.get('/api/family/:code', async (req, res) => {
    const parent = await db.get('SELECT id FROM Users WHERE family_code = ?', [req.params.code]);
    if (!parent) return res.status(404).send({ error: 'Family not found' });

    const children = await db.all('SELECT id, name FROM Children WHERE parent_id = ?', [parent.id]);
    res.send(children);
});

app.post('/api/child/login', async (req, res) => {
    const { childId, pin } = req.body;
    const child = await db.get('SELECT * FROM Children WHERE id = ?', [childId]);
    if (child && child.pin === pin) {
        const token = jwt.sign({ id: child.id, name: child.name, role: 'child', parent_id: child.parent_id }, JWT_SECRET);
        res.send({ token, child: { id: child.id, name: child.name, role: 'child', parent_id: child.parent_id } });
    } else {
        res.status(401).send({ error: 'Invalid PIN' });
    }
});

// Task Management (Parent)
app.post('/api/parent/tasks', authenticateToken, async (req, res) => {
    const { child_id, title, description, coins } = req.body;
    const date = new Date().toISOString().split('T')[0];
    try {
        await db.run('INSERT INTO Tasks (child_id, title, description, coins, date) VALUES (?, ?, ?, ?, ?)', [child_id, title, description, coins, date]);
        res.status(201).send({ message: 'Task assigned' });
    } catch (error) {
        res.status(400).send({ error: 'Failed to assign task' });
    }
});

app.get('/api/parent/tasks/:childId', authenticateToken, async (req, res) => {
    const tasks = await db.all('SELECT * FROM Tasks WHERE child_id = ?', [req.params.childId]);
    res.send(tasks);
});

// Task Completion (Child)
app.get('/api/child/tasks', authenticateToken, async (req, res) => {
    const tasks = await db.all('SELECT * FROM Tasks WHERE child_id = ? AND date = ?', [req.user.id, new Date().toISOString().split('T')[0]]);
    res.send(tasks);
});

app.post('/api/child/tasks/:taskId/complete', authenticateToken, async (req, res) => {
    const taskId = req.params.taskId;
    const task = await db.get('SELECT * FROM Tasks WHERE id = ?', [taskId]);
    if (!task) return res.status(404).send({ error: 'Task not found' });

    await db.run('UPDATE Tasks SET status = "completed" WHERE id = ?', [taskId]);
    
    // Add coins to child
    await db.run('UPDATE Children SET total_coins = total_coins + ? WHERE id = ?', [task.coins, req.user.id]);
    
    // Add to ledger
    await db.run('INSERT INTO CoinLedger (child_id, amount, type, date, description) VALUES (?, ?, "earned", ?, ?)', 
        [req.user.id, task.coins, new Date().toISOString().split('T')[0], `Completed task: ${task.title}`]);

    res.send({ message: 'Task completed and coins awarded' });
});

// Reward Management (Parent)
app.post('/api/parent/rewards', authenticateToken, async (req, res) => {
    const { title, coin_cost, image_url } = req.body;
    try {
        await db.run('INSERT INTO Rewards (parent_id, title, coin_cost, image_url) VALUES (?, ?, ?, ?)', [req.user.id, title, coin_cost, image_url]);
        res.json({ message: 'Reward created' });
    } catch (error) {
        res.status(400).send({ error: 'Failed to create reward' });
    }
});

app.delete('/api/parent/rewards/:id', authenticateToken, async (req, res) => {
    try {
        const result = await db.run('DELETE FROM Rewards WHERE id = ? AND parent_id = ?', [req.params.id, req.user.id]);
        if (result.changes === 0) {
            return res.status(404).send({ error: 'Reward not found or not authorized' });
        }
        res.status(200).send({ message: 'Reward deleted' });
    } catch (error) {
        res.status(500).send({ error: 'Failed to delete reward' });
    }
});

app.get('/api/parent/rewards', authenticateToken, async (req, res) => {
    const rewards = await db.all('SELECT * FROM Rewards WHERE parent_id = ?', [req.user.id]);
    res.send(rewards);
});

// Redemption Flow
app.post('/api/child/redeem', authenticateToken, async (req, res) => {
    const { reward_id } = req.body;
    const reward = await db.get('SELECT * FROM Rewards WHERE id = ?', [reward_id]);
    const child = await db.get('SELECT * FROM Children WHERE id = ?', [req.user.id]);

    if (!reward || !child) return res.status(404).send({ error: 'Reward or child not found' });
    if (child.total_coins < reward.coin_cost) return res.status(400).send({ error: 'Not enough coins' });

    const date = new Date().toISOString().split('T')[0];
    await db.run('INSERT INTO RedemptionRequests (child_id, reward_id, date) VALUES (?, ?, ?)', [req.user.id, reward_id, date]);
    
    // Deduct coins and update ledger
    await db.run('UPDATE Children SET total_coins = total_coins - ? WHERE id = ?', [reward.coin_cost, req.user.id]);
    await db.run('INSERT INTO CoinLedger (child_id, amount, type, date, description) VALUES (?, ?, "redeemed", ?, ?)', 
        [req.user.id, reward.coin_cost, date, `Requested reward: ${reward.title}`]);

    res.send({ message: 'Redemption request sent' });
});

app.get('/api/parent/redemptions', authenticateToken, async (req, res) => {
    const redemptions = await db.all(`
        SELECT rr.*, c.name as child_name, r.title as reward_title, r.coin_cost 
        FROM RedemptionRequests rr
        JOIN Children c ON rr.child_id = c.id
        JOIN Rewards r ON rr.reward_id = r.id
        WHERE c.parent_id = ?
    `, [req.user.id]);
    res.send(redemptions);
});

app.post('/api/parent/redemptions/:id/approve', authenticateToken, async (req, res) => {
    await db.run('UPDATE RedemptionRequests SET status = "approved" WHERE id = ?', [req.params.id]);
    res.send({ message: 'Redemption approved' });
});
