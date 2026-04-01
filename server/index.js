const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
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

// Rate limiting for login routes
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 10, // limit each IP to 10 requests per windowMs
    message: { error: 'Too many login attempts from this IP, please try again after 15 minutes' }
});

let db;

// Initialize Database + Migrate plain-text PINs
initDb().then(async database => {
    db = database;
    console.log('Database initialized');

    // PIN Migration: hash any PINs not already bcrypt-hashed
    try {
        const children = await db.all('SELECT id, pin FROM Children');
        for (const child of children) {
            if (child.pin && !child.pin.startsWith('$2')) {
                const hashed = await bcrypt.hash(child.pin, 10);
                await db.run('UPDATE Children SET pin = ? WHERE id = ?', [hashed, child.id]);
                console.log(`[Migration] Hashed PIN for child ${child.id}`);
            }
        }
        console.log('[Migration] PIN migration complete');
    } catch (e) {
        console.error('[Migration] PIN migration failed:', e);
    }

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

app.post('/api/parent/login', loginLimiter, async (req, res) => {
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
    let { name, pin, age, avatar_url } = req.body;
    name = name || 'New Child';
    pin = pin || '0000';
    try {
        const ageVal = parseInt(age);
        const hashedPin = await bcrypt.hash(String(pin), 10); // FIX 1: hash PIN
        const result = await db.run('INSERT INTO Children (parent_id, name, pin, age, avatar_url) VALUES (?, ?, ?, ?, ?)', 
            [req.user.id, name, hashedPin, isNaN(ageVal) ? null : ageVal, avatar_url]);
        res.status(201).send({ id: result.lastID, name, age: isNaN(ageVal) ? null : ageVal, avatar_url });
    } catch (error) {
        console.error('Child creation error:', error);
        res.status(400).send({ error: 'Failed to create child profile' });
    }
});

app.get('/api/parent/children', authenticateToken, async (req, res) => {
    const children = await db.all('SELECT * FROM Children WHERE parent_id = ?', [req.user.id]);
    res.send(children);
});

// Update Child Profile
app.put('/api/parent/children/:id', authenticateToken, async (req, res) => {
    const { name, pin, age, avatar_url } = req.body;
    try {
        const existing = await db.get('SELECT * FROM Children WHERE id = ? AND parent_id = ?', [req.params.id, req.user.id]);
        if (!existing) return res.status(404).send({ error: 'Child not found or unauthorized' });

        const newName = name || existing.name;
        const newAvatar = avatar_url || existing.avatar_url;
        const newAge = (age !== undefined && age !== null && age !== '') ? parseInt(age) : existing.age;

        let updateQuery = 'UPDATE Children SET name = ?, age = ?, avatar_url = ?';
        let params = [newName, isNaN(newAge) ? null : newAge, newAvatar];

        if (pin && String(pin).trim() !== '') {
            const hashedPin = await bcrypt.hash(String(pin), 10); // Hash only if PIN provided
            updateQuery += ', pin = ?';
            params.push(hashedPin);
        }

        updateQuery += ' WHERE id = ? AND parent_id = ?';
        params.push(parseInt(req.params.id), req.user.id);

        await db.run(updateQuery, params);
        res.send({ message: 'Child profile updated' });
    } catch (error) {
        console.error('Update Error:', error);
        res.status(400).send({ error: 'Failed to update child profile' });
    }
});

// Delete Child Profile
app.delete('/api/parent/children/:id', authenticateToken, async (req, res) => {
    console.log(`DELETE /api/parent/children/${req.params.id} - User: ${req.user.id}`);
    try {
        // Verify ownership
        const child = await db.get('SELECT id FROM Children WHERE id = ? AND parent_id = ?', [req.params.id, req.user.id]);
        console.log('Child Ownership check:', child);
        if (!child) return res.status(404).send({ error: 'Child not found or unauthorized' });

        // Delete associated data first
        await db.run('DELETE FROM Tasks WHERE child_id = ?', [req.params.id]);
        await db.run('DELETE FROM RedemptionRequests WHERE child_id = ?', [req.params.id]);
        await db.run('DELETE FROM CoinLedger WHERE child_id = ?', [req.params.id]);
        await db.run('DELETE FROM EvaluationSubmissions WHERE child_id = ?', [req.params.id]);
        await db.run('DELETE FROM LearningProgress WHERE child_id = ?', [req.params.id]);
        await db.run('DELETE FROM PurchaseRequests WHERE child_id = ?', [req.params.id]);
        
        // Delete child
        const result = await db.run('DELETE FROM Children WHERE id = ?', [req.params.id]);
        console.log('Delete Result:', result);
        
        res.send({ message: 'Child profile and associated data deleted' });
    } catch (error) {
        console.error('Delete Error:', error);
        res.status(500).send({ error: 'Failed to delete child profile' });
    }
});

// Child Login Route
// Child Login - Family-Based Flow
app.get('/api/family/:code', async (req, res) => {
    const parent = await db.get('SELECT id FROM Users WHERE family_code = ?', [req.params.code]);
    if (!parent) return res.status(404).send({ error: 'Family not found' });

    const children = await db.all('SELECT id, name FROM Children WHERE parent_id = ?', [parent.id]);
    res.send(children);
});

app.post('/api/child/login', loginLimiter, async (req, res) => {
    const { childId, pin } = req.body;
    const child = await db.get('SELECT * FROM Children WHERE id = ?', [childId]);
    // FIX 3: Use bcrypt.compare instead of plain-text comparison
    if (child && await bcrypt.compare(String(pin), child.pin)) {
        // FIX 5: Do NOT embed age in JWT — fetch fresh from DB on each request
        const token = jwt.sign({ id: child.id, name: child.name, role: 'child', parent_id: child.parent_id, avatar_url: child.avatar_url }, JWT_SECRET);
        res.send({ token, child: { id: child.id, name: child.name, role: 'child', age: child.age, parent_id: child.parent_id, avatar_url: child.avatar_url } });
    } else {
        res.status(401).send({ error: 'Invalid PIN' });
    }
});

// Task Management (Parent)
app.post('/api/parent/tasks', authenticateToken, async (req, res) => {
    const { child_id, title, description, coins } = req.body;
    const date = new Date().toISOString().split('T')[0];
    try {
        // FIX 3: Verify child belongs to this parent before assigning a task
        const child = await db.get('SELECT id FROM Children WHERE id = ? AND parent_id = ?', [child_id, req.user.id]);
        if (!child) return res.status(403).send({ error: 'You cannot assign tasks to this child' });
        await db.run('INSERT INTO Tasks (child_id, title, description, coins, date) VALUES (?, ?, ?, ?, ?)', [child_id, title, description, coins, date]);
        res.status(201).send({ message: 'Task assigned' });
    } catch (error) {
        res.status(400).send({ error: 'Failed to assign task' });
    }
});

app.get('/api/parent/tasks/:childId', authenticateToken, async (req, res) => {
    // FIX 4: Only return tasks for children owned by this parent
    const child = await db.get('SELECT id FROM Children WHERE id = ? AND parent_id = ?', [req.params.childId, req.user.id]);
    if (!child) return res.status(403).send({ error: 'Access denied' });
    const tasks = await db.all('SELECT * FROM Tasks WHERE child_id = ?', [req.params.childId]);
    res.send(tasks);
});

// Task Completion (Child)
app.get('/api/child/tasks', authenticateToken, async (req, res) => {
    // FIX 6: Show all pending tasks, ordered by date
    const tasks = await db.all('SELECT * FROM Tasks WHERE child_id = ? AND status = "pending" ORDER BY date ASC', [req.user.id]);
    res.send(tasks);
});

app.post('/api/child/tasks/:taskId/complete', authenticateToken, async (req, res) => {
    const taskId = req.params.taskId;
    // FIX 2: Ensure task belongs to this child AND is still pending
    const task = await db.get('SELECT * FROM Tasks WHERE id = ? AND child_id = ?', [taskId, req.user.id]);
    if (!task) return res.status(404).send({ error: 'Task not found' });
    if (task.status === 'completed') return res.status(400).send({ error: 'Task already completed' });

    await db.run('UPDATE Tasks SET status = "completed" WHERE id = ?', [taskId]);
    
    // Add coins to child
    await db.run('UPDATE Children SET total_coins = total_coins + ? WHERE id = ?', [task.coins, req.user.id]);
    
    // Add to ledger
    await db.run('INSERT INTO CoinLedger (child_id, amount, type, date, description) VALUES (?, ?, "earned", ?, ?)', 
        [req.user.id, task.coins, new Date().toISOString().split('T')[0], `Completed task: ${task.title}`]);

    res.send({ message: 'Task completed and coins awarded' });
});

// Update Child's own profile (Avatar/PIN)
app.get('/api/child/profile', authenticateToken, async (req, res) => {
    if (req.user.role !== 'child') return res.status(403).send({ error: 'Only children can access this' });
    try {
        const child = await db.get('SELECT id, name, pin, age, total_coins, avatar_url, parent_id FROM Children WHERE id = ?', [req.user.id]);
        res.send(child);
    } catch (error) {
        res.status(500).send({ error: 'Failed to fetch child profile' });
    }
});

app.put('/api/child/profile', authenticateToken, async (req, res) => {
    const { pin, avatar_url } = req.body;
    if (req.user.role !== 'child') return res.status(403).send({ error: 'Only children can update their own profile here' });
    
    try {
        const updates = [];
        const params = [];
        if (pin) {
            // FIX 4: Hash PIN when child updates their own profile
            updates.push('pin = ?');
            params.push(await bcrypt.hash(String(pin), 10));
        }
        if (avatar_url) {
            updates.push('avatar_url = ?');
            params.push(avatar_url);
        }
        if (updates.length === 0) return res.status(400).send({ error: 'Nothing to update' });
        params.push(req.user.id);
        await db.run(`UPDATE Children SET ${updates.join(', ')} WHERE id = ?`, params);
        res.send({ message: 'Profile updated successfully' });
    } catch (error) {
        res.status(500).send({ error: 'Failed to update profile' });
    }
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
    if (req.user.role !== 'parent') return res.sendStatus(403);
    try {
        const check = await db.get(`
            SELECT rr.id FROM RedemptionRequests rr
            JOIN Children c ON rr.child_id = c.id
            WHERE rr.id = ? AND c.parent_id = ?
        `, [req.params.id, req.user.id]);
        
        if (!check) return res.status(404).send({ error: 'Redemption request not found' });

        await db.run('UPDATE RedemptionRequests SET status = "approved" WHERE id = ?', [req.params.id]);
        res.send({ message: 'Redemption approved' });
    } catch (error) {
        res.status(500).send({ error: 'Failed to approve redemption' });
    }
});

// --- Cloud Sync API ---

// Mock Cloud Data (Simulating Supabase/Remote Source)
const MOCK_CLOUD_DATA = {
    version: 2,
    materials: [
        {
            title: "Advanced Solar System Guide",
            description: "A deep dive into the outer planets.",
            type: "study",
            url: "https://example.com/solar.pdf",
            tags: "Science, Space, Advanced",
            min_age: 10,
            max_age: 15,
            content_version: 2,
            updated_at: new Date().toISOString()
        },
        {
            title: "Ancient civilizations Quiz",
            description: "Test your knowledge of Egypt and Rome.",
            type: "exam",
            url: "",
            tags: "History, Social Studies",
            min_age: 5,
            max_age: 12,
            content_version: 2,
            updated_at: new Date().toISOString()
        }
    ]
};

// Sync endpoint acting as a proxy to the Cloud source
app.get('/api/sync/resources', authenticateToken, async (req, res) => {
    try {
        // In a real app, this would fetch from Supabase:
        // const { data } = await supabase.from('materials').select('*').gt('content_version', req.query.local_version);
        
        const localVersion = parseInt(req.query.version || 0);
        
        // Only send materials that are newer than the local version
        if (MOCK_CLOUD_DATA.version > localVersion) {
            res.send({
                latest_version: MOCK_CLOUD_DATA.version,
                updates: MOCK_CLOUD_DATA.materials
            });
        } else {
            res.send({ latest_version: localVersion, updates: [] });
        }
    } catch (error) {
        res.status(500).send({ error: 'Sync failed' });
    }
});

// Endpoint to persist cloud updates into the local SQLite database (The "Local Cache")
app.post('/api/sync/upsert', authenticateToken, async (req, res) => {
    const { updates } = req.body;
    const parentId = req.user.role === 'parent' ? req.user.id : req.user.parent_id;
    
    try {
        for (const material of updates) {
            // Check if material with this title already exists for this parent
            const existing = await db.get('SELECT id FROM LearningMaterials WHERE title = ? AND parent_id = ?', [material.title, parentId]);
            
            if (existing) {
                await db.run(`
                    UPDATE LearningMaterials 
                    SET description = ?, type = ?, url = ?, min_age = ?, max_age = ?, tags = ?, content_version = ?, updated_at = ?
                    WHERE id = ?
                `, [material.description, material.type, material.url, material.min_age || 0, material.max_age || 18, material.tags, material.content_version, material.updated_at, existing.id]);
            } else {
                await db.run(`
                    INSERT INTO LearningMaterials (parent_id, title, description, type, url, min_age, max_age, tags, is_purchased, content_version, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
                `, [parentId, material.title, material.description, material.type, material.url, material.min_age || 0, material.max_age || 18, material.tags, material.content_version, material.updated_at]);
            }
        }
        res.send({ message: 'Local cache updated successfully' });
    } catch (error) {
        console.error('Upsert failed:', error);
        res.status(500).send({ error: 'Failed to update local cache' });
    }
});

// --- Learning Hub API ---

// Learning Materials & Sync
app.get('/api/learning', authenticateToken, async (req, res) => {
    try {
        let materials;
        if (req.user.role === 'parent') {
            materials = await db.all('SELECT * FROM LearningMaterials WHERE parent_id = ? ORDER BY created_at DESC', [req.user.id]);
        } else {
            // Child view: Filter by age and Hide URL if not purchased
            const rawMaterials = await db.all(`
                SELECT m.* FROM LearningMaterials m 
                JOIN Children c ON m.parent_id = c.parent_id 
                WHERE c.id = ? AND m.min_age <= c.age AND m.max_age >= c.age
                ORDER BY m.created_at DESC`, [req.user.id]);
            
            materials = rawMaterials.map(m => {
                if (!m.is_purchased) {
                    const { url, ...safeMaterial } = m;
                    return { ...safeMaterial, locked: true };
                }
                return { ...m, locked: false };
            });
        }
        
        // If child, also get their progress
        if (req.user.role === 'child') {
            const progress = await db.all('SELECT material_id, status FROM LearningProgress WHERE child_id = ?', [req.user.id]);
            const materialsWithProgress = materials.map(m => ({
                ...m,
                status: progress.find(p => p.material_id === m.id)?.status || 'pending'
            }));
            return res.send(materialsWithProgress);
        }
        
        res.send(materials);
    } catch (error) {
        res.status(500).send({ error: 'Failed to fetch learning materials' });
    }
});

// Create learning material (Parent only - marked as purchased by default)
app.post('/api/learning', authenticateToken, async (req, res) => {
    if (req.user.role !== 'parent') return res.status(403).send({ error: 'Only parents can create materials' });
    const { title, description, type, url, price, min_age, max_age, tags } = req.body;
    try {
        await db.run(
            'INSERT INTO LearningMaterials (parent_id, title, description, type, url, price, min_age, max_age, tags, is_purchased) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)',
            [req.user.id, title, description, type, url, price || 0, min_age || 0, max_age || 18, tags]
        );
        res.status(201).send({ message: 'Learning material created' });
    } catch (error) {
        res.status(400).send({ error: 'Failed to create learning material' });
    }
});

// Unlock/Purchase a material for the child
app.post('/api/learning/:id/buy', authenticateToken, async (req, res) => {
    if (req.user.role !== 'parent') return res.status(403).send({ error: 'Only parents can purchase materials' });
    try {
        const result = await db.run('UPDATE LearningMaterials SET is_purchased = 1 WHERE id = ? AND parent_id = ?', [req.params.id, req.user.id]);
        if (result.changes === 0) return res.status(404).send({ error: 'Material not found or unauthorized' });
        res.send({ message: 'Material unlocked for your children!' });
    } catch (error) {
        res.status(500).send({ error: 'Failed to unlock material' });
    }
});

app.post('/api/child/request-purchase', authenticateToken, async (req, res) => {
    if (req.user.role !== 'child') return res.status(403).json({ error: 'Only children can request' });
    const { materialId } = req.body;
    try {
        await db.run('INSERT INTO PurchaseRequests (child_id, material_id) VALUES (?, ?)', [req.user.id, materialId]);
        res.json({ message: 'Request sent to parent' });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/parent/purchase-requests', authenticateToken, async (req, res) => {
    if (req.user.role !== 'parent') return res.status(403).json({ error: 'Unauthorized' });
    try {
        const requests = await db.all(`
            SELECT pr.*, c.name as child_name, m.title as material_title, m.price 
            FROM PurchaseRequests pr
            JOIN Children c ON pr.child_id = c.id
            JOIN LearningMaterials m ON pr.material_id = m.id
            WHERE c.parent_id = ? AND pr.status = 'pending'
        `, [req.user.id]);
        res.json(requests);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/parent/purchase-requests/:id/:action', authenticateToken, async (req, res) => {
    if (req.user.role !== 'parent') return res.status(403).json({ error: 'Unauthorized' });
    const { id, action } = req.params; // action: 'approve' or 'reject'
    try {
        // Security check: Verify the request belongs to a child of this parent
        const request = await db.get(`
            SELECT pr.* FROM PurchaseRequests pr
            JOIN Children c ON pr.child_id = c.id
            WHERE pr.id = ? AND c.parent_id = ?
        `, [id, req.user.id]);
        
        if (!request) return res.status(404).json({ error: 'Request not found or unauthorized' });

        const status = action === 'approve' ? 'approved' : 'rejected';
        await db.run('UPDATE PurchaseRequests SET status = ? WHERE id = ?', [status, id]);
        
        if (action === 'approve') {
            await db.run('UPDATE LearningMaterials SET is_purchased = 1 WHERE id = ?', [request.material_id]);
        }
        res.json({ message: `Request ${action}d` });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Delete learning material (Parent only)
app.delete('/api/learning/:id', authenticateToken, async (req, res) => {
    if (req.user.role !== 'parent') return res.status(403).send({ error: 'Only parents can delete materials' });
    try {
        const result = await db.run('DELETE FROM LearningMaterials WHERE id = ? AND parent_id = ?', [req.params.id, req.user.id]);
        if (result.changes === 0) return res.status(404).send({ error: 'Material not found or unauthorized' });
        
        // Cleanup progress
        await db.run('DELETE FROM LearningProgress WHERE material_id = ?', [req.params.id]);
        
        res.send({ message: 'Learning material deleted' });
    } catch (error) {
        res.status(500).send({ error: 'Failed to delete material' });
    }
});

// Mark material as completed (Child only)
app.post('/api/learning/:id/complete', authenticateToken, async (req, res) => {
    if (req.user.role !== 'child') return res.status(403).send({ error: 'Only children can complete materials' });
    try {
        await db.run(
            'INSERT INTO LearningProgress (child_id, material_id, status, completed_at) VALUES (?, ?, "completed", CURRENT_TIMESTAMP) ON CONFLICT(child_id, material_id) DO UPDATE SET status="completed", completed_at=CURRENT_TIMESTAMP',
            [req.user.id, req.params.id]
        );
        res.send({ message: 'Progress updated' });
    } catch (error) {
        res.status(400).send({ error: 'Failed to update progress' });
    }
});

// --- Evaluation System API ---

// Create Evaluation (Parent only)
app.post('/api/evaluations', authenticateToken, async (req, res) => {
    if (req.user.role !== 'parent') return res.status(403).send({ error: 'Only parents can create evaluations' });
    const { title, description, duration_minutes, reward_coins, min_age, max_age, questions } = req.body;
    try {
        const result = await db.run(
            'INSERT INTO Evaluations (parent_id, title, description, duration_minutes, reward_coins, min_age, max_age) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [req.user.id, title, description, duration_minutes, reward_coins, min_age || 0, max_age || 18]
        );
        const evalId = result.lastID;

        // Insert questions
        for (const q of questions) {
            await db.run(
                'INSERT INTO EvaluationQuestions (evaluation_id, question_text, options, correct_answer, type) VALUES (?, ?, ?, ?, ?)',
                [evalId, q.question_text, JSON.stringify(q.options), q.correct_answer, q.type || 'multiple-choice']
            );
        }
        res.status(201).send({ message: 'Evaluation created', id: evalId });
    } catch (error) {
        res.status(400).send({ error: 'Failed to create evaluation' });
    }
});

// Get all evaluations (Parent sees theirs, Child sees their parent's)
app.get('/api/evaluations', authenticateToken, async (req, res) => {
    try {
        const parentId = req.user.role === 'parent' ? req.user.id : req.user.parent_id;
        let evals;
        
        if (req.user.role === 'parent') {
            evals = await db.all('SELECT * FROM Evaluations WHERE parent_id = ? ORDER BY created_at DESC', [parentId]);
        } else {
            // Child view: Filter by age
            evals = await db.all(`
                SELECT e.* FROM Evaluations e 
                JOIN Children c ON e.parent_id = c.parent_id 
                WHERE c.id = ? AND e.min_age <= c.age AND e.max_age >= c.age
                ORDER BY e.created_at DESC`, [req.user.id]);
        }
        
        // If child, also get their submission details
        if (req.user.role === 'child') {
            const submissions = await db.all('SELECT evaluation_id, status, score, parent_notes, answers, time_spent_seconds FROM EvaluationSubmissions WHERE child_id = ?', [req.user.id]);
            const evalsWithStatus = evals.map(e => ({
                ...e,
                submission: submissions.find(s => s.evaluation_id === e.id) || null
            }));
            return res.send(evalsWithStatus);
        }
        res.send(evals);
    } catch (error) {
        res.status(500).send({ error: 'Failed to fetch evaluations' });
    }
});

// Get single evaluation with questions
app.get('/api/evaluations/:id', authenticateToken, async (req, res) => {
    try {
        const evaluation = await db.get('SELECT * FROM Evaluations WHERE id = ?', [req.params.id]);
        if (!evaluation) return res.status(404).send({ error: 'Evaluation not found' });
        
        const questions = await db.all('SELECT * FROM EvaluationQuestions WHERE evaluation_id = ?', [req.params.id]);
        const parsedQuestions = questions.map(q => ({
            ...q,
            options: JSON.parse(q.options || '[]')
        }));
        
        res.send({ ...evaluation, questions: parsedQuestions });
    } catch (error) {
        res.status(500).send({ error: 'Failed to fetch evaluation' });
    }
});

// Submit evaluation (Child only)
app.post('/api/evaluations/:id/submit', authenticateToken, async (req, res) => {
    if (req.user.role !== 'child') return res.status(403).send({ error: 'Only children can submit evaluations' });
    const { answers, time_spent_seconds, score } = req.body;
    try {
        // Loophole fix: Check for existing submission
        const existing = await db.get('SELECT id FROM EvaluationSubmissions WHERE child_id = ? AND evaluation_id = ? AND status IN ("pending", "approved")', [req.user.id, req.params.id]);
        if (existing) return res.status(400).send({ error: 'Evaluation already submitted or completed' });

        await db.run(
            'INSERT INTO EvaluationSubmissions (child_id, evaluation_id, answers, score, time_spent_seconds, status) VALUES (?, ?, ?, ?, ?, "pending")',
            [req.user.id, req.params.id, JSON.stringify(answers), score, time_spent_seconds]
        );
        res.status(201).send({ message: 'Evaluation submitted for review' });
    } catch (error) {
        res.status(400).send({ error: 'Failed to submit evaluation' });
    }
});

// Get submissions for parent review
app.get('/api/parent/submissions', authenticateToken, async (req, res) => {
    if (req.user.role !== 'parent') return res.sendStatus(403);
    try {
        const submissions = await db.all(`
            SELECT es.*, c.name as child_name, e.title as evaluation_title, e.reward_coins
            FROM EvaluationSubmissions es
            JOIN Children c ON es.child_id = c.id
            JOIN Evaluations e ON es.evaluation_id = e.id
            WHERE e.parent_id = ? AND es.status = "pending"
            ORDER BY es.submitted_at DESC
        `, [req.user.id]);
        res.send(submissions);
    } catch (error) {
        res.status(500).send({ error: 'Failed to fetch submissions' });
    }
});

// Approve submission and award coins
app.post('/api/parent/submissions/:id/approve', authenticateToken, async (req, res) => {
    if (req.user.role !== 'parent') return res.sendStatus(403);
    const { score, parent_notes } = req.body;
    try {
        const submission = await db.get(`
            SELECT es.*, e.reward_coins, e.title as eval_title, c.id as child_id
            FROM EvaluationSubmissions es
            JOIN Evaluations e ON es.evaluation_id = e.id
            JOIN Children c ON es.child_id = c.id
            WHERE es.id = ? AND e.parent_id = ?
        `, [req.params.id, req.user.id]);

        if (!submission) return res.status(404).send({ error: 'Submission not found' });
        if (submission.status !== 'pending') return res.status(400).send({ error: 'Submission already processed' });

        await db.run(
            'UPDATE EvaluationSubmissions SET status = "approved", score = ?, parent_notes = ? WHERE id = ?', 
            [score || submission.score, parent_notes, req.params.id]
        );
        
        // Award coins
        await db.run('UPDATE Children SET total_coins = total_coins + ? WHERE id = ?', [submission.reward_coins, submission.child_id]);
        
        // Log to ledger
        const date = new Date().toISOString().split('T')[0];
        await db.run('INSERT INTO CoinLedger (child_id, amount, type, date, description) VALUES (?, ?, "earned", ?, ?)', 
            [submission.child_id, submission.reward_coins, date, `Passed Eval: ${submission.eval_title} (Score: ${score || submission.score})`]);

        res.send({ message: 'Submission marked and coins awarded' });
    } catch (error) {
        res.status(500).send({ error: 'Failed to approve submission' });
    }
});

// Reject submission (needs work)
app.post('/api/parent/submissions/:id/reject', authenticateToken, async (req, res) => {
    if (req.user.role !== 'parent') return res.sendStatus(403);
    const { parent_notes } = req.body;
    try {
        const submission = await db.get(
            'SELECT id, status FROM EvaluationSubmissions WHERE id = ?', 
            [req.params.id]
        );

        if (!submission) return res.status(404).send({ error: 'Submission not found' });
        if (submission.status !== 'pending') return res.status(400).send({ error: 'Submission already processed' });

        await db.run(
            'UPDATE EvaluationSubmissions SET status = "rejected", score = 0, parent_notes = ? WHERE id = ?', 
            [parent_notes, req.params.id]
        );

        res.send({ message: 'Submission rejected' });
    } catch (error) {
        res.status(500).send({ error: 'Failed to reject submission' });
    }
});

// Analytics API (Parent only)
app.get('/api/parent/analytics', authenticateToken, async (req, res) => {
    if (req.user.role !== 'parent') return res.sendStatus(403);
    try {
        const children = await db.all('SELECT id, name, total_coins FROM Children WHERE parent_id = ?', [req.user.id]);
        const analyticsData = [];

        for (const child of children) {
            // 1. Coin History (Last 7 days)
            const coinHistory = await db.all(`
                SELECT date, SUM(amount) as earned 
                FROM CoinLedger 
                WHERE child_id = ? AND type = 'earned' 
                AND date >= date('now', '-7 days')
                GROUP BY date ORDER BY date ASC
            `, [child.id]);

            // 2. Task Stats
            const taskStats = await db.get(`
                SELECT 
                    COUNT(*) as total,
                    SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed
                FROM Tasks WHERE child_id = ?
            `, [child.id]);

            // 3. Evaluation Stats
            const evalStats = await db.get(`
                SELECT AVG(score) as avg_score, COUNT(*) as attempts
                FROM EvaluationSubmissions 
                WHERE child_id = ? AND status = 'approved'
            `, [child.id]);

            analyticsData.push({
                id: child.id,
                name: child.name,
                current_coins: child.total_coins,
                coin_history: coinHistory,
                tasks: {
                    total: taskStats.total || 0,
                    completed: taskStats.completed || 0
                },
                evaluations: {
                    avg_score: Math.round(evalStats.avg_score || 0),
                    attempts: evalStats.attempts || 0
                }
            });
        }
        res.send(analyticsData);
    } catch (error) {
        console.error('Analytics failed:', error);
        res.status(500).send({ error: 'Failed to fetch analytics' });
    }
});

// Delete Evaluation (Parent only)
app.delete('/api/evaluations/:id', authenticateToken, async (req, res) => {
    if (req.user.role !== 'parent') return res.status(403).send({ error: 'Only parents can delete evaluations' });
    try {
        const result = await db.run('DELETE FROM Evaluations WHERE id = ? AND parent_id = ?', [req.params.id, req.user.id]);
        if (result.changes === 0) return res.status(404).send({ error: 'Evaluation not found or unauthorized' });
        
        // Cleanup questions and submissions
        await db.run('DELETE FROM EvaluationQuestions WHERE evaluation_id = ?', [req.params.id]);
        await db.run('DELETE FROM EvaluationSubmissions WHERE evaluation_id = ?', [req.params.id]);
        
        res.send({ message: 'Evaluation deleted' });
    } catch (error) {
        res.status(500).send({ error: 'Failed to delete evaluation' });
    }
});

app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
