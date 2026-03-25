import React, { useState, useEffect } from 'react';
import { api } from '../api';

const REWARD_ICONS = [
    { name: 'Gift', url: 'https://cdn-icons-png.flaticon.com/512/1169/1169905.png' },
    { name: 'Game', url: 'https://cdn-icons-png.flaticon.com/512/686/686588.png' },
    { name: 'TV', url: 'https://cdn-icons-png.flaticon.com/512/716/716429.png' },
    { name: 'Book', url: 'https://cdn-icons-png.flaticon.com/512/2702/2702134.png' },
    { name: 'Star', url: 'https://cdn-icons-png.flaticon.com/512/1828/1828884.png' }
];

const ParentDashboard = ({ user }) => {
    const [children, setChildren] = useState([]);
    const [selectedChild, setSelectedChild] = useState(null);
    const [tasks, setTasks] = useState([]);
    const [rewards, setRewards] = useState([]);
    const [redemptions, setRedemptions] = useState([]);
    const [selectedIcon, setSelectedIcon] = useState(REWARD_ICONS[0].url);
    const [view, setView] = useState('overview'); // overview, add-child, child-detail, add-task, add-reward, manage-rewards

    useEffect(() => {
        fetchChildren();
        fetchRewards();
        fetchRedemptions();
    }, []);

    const fetchChildren = async () => {
        try {
            const data = await api.get('/parent/children');
            setChildren(data);
        } catch (err) { console.error(err); }
    };

    const fetchTasks = async (childId) => {
        try {
            const data = await api.get(`/parent/tasks/${childId}`);
            setTasks(data);
        } catch (err) { console.error(err); }
    };

    const fetchRewards = async () => {
        try {
            const data = await api.get('/parent/rewards');
            setRewards(data);
        } catch (err) { console.error(err); }
    };

    const fetchRedemptions = async () => {
        try {
            const data = await api.get('/parent/redemptions');
            setRedemptions(data);
        } catch (err) { console.error(err); }
    };

    const handleAddChild = async (e) => {
        e.preventDefault();
        const form = e.target;
        await api.post('/parent/children', { name: form.name.value, pin: form.pin.value });
        fetchChildren();
        setView('overview');
    };

    const handleAddTask = async (e) => {
        e.preventDefault();
        const form = e.target;
        await api.post('/parent/tasks', { 
            child_id: selectedChild.id, 
            title: form.title.value, 
            description: form.description.value, 
            coins: parseInt(form.coins.value) 
        });
        fetchTasks(selectedChild.id);
        setView('child-detail');
    };

    const handleAddReward = async (e) => {
        e.preventDefault();
        const form = e.target;
        await api.post('/parent/rewards', { 
            title: form.title.value, 
            coin_cost: parseInt(form.coins.value),
            image_url: selectedIcon
        });
        fetchRewards();
        setView('manage-rewards');
    };

    const handleApproveRedemption = async (requestId) => {
        await api.post(`/parent/redemptions/${requestId}/approve`);
        fetchRedemptions();
        fetchChildren();
    };

    const handleDeleteReward = async (rewardId) => {
        if (!window.confirm('Are you sure you want to delete this reward?')) return;
        await api.delete(`/parent/rewards/${rewardId}`);
        fetchRewards();
    };

    return (
        <div className="animate-fade-in">
            <nav style={{ display: 'flex', gap: '1rem', marginBottom: '2rem', overflowX: 'auto', paddingBottom: '0.5rem' }}>
                <button onClick={() => setView('overview')} className={view === 'overview' ? '' : 'secondary'}>Overview</button>
                <button onClick={() => setView('manage-rewards')} className={view === 'manage-rewards' ? '' : 'secondary'}>Reward Store</button>
                <button onClick={() => setView('add-child')} className={view === 'add-child' ? '' : 'secondary'}>Add Child</button>
            </nav>

            {view === 'manage-rewards' && (
                <div className="animate-fade-in">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                        <h2>Reward Store</h2>
                        <button onClick={() => setView('add-reward')}>+ Create Reward</button>
                    </div>
                    <div className="grid">
                        {rewards.length > 0 ? rewards.map(reward => (
                            <div key={reward.id} className="card">
                                <h3>{reward.title}</h3>
                                <p>Cost: ₵{reward.coin_cost}</p>
                                <button onClick={() => handleDeleteReward(reward.id)} className="secondary" style={{ marginTop: '1rem', color: 'var(--secondary)', borderColor: 'var(--secondary)' }}>Delete</button>
                            </div>
                        )) : (
                            <div className="card" style={{ gridColumn: '1 / -1', textAlign: 'center' }}>
                                <p style={{ color: 'var(--text-muted)' }}>No rewards added yet.</p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {view === 'overview' && (
                <div className="animate-fade-in">
                    <div className="card" style={{ marginBottom: '2rem', textAlign: 'center', border: '1px solid var(--primary)' }}>
                        <h3 style={{ marginBottom: '0.5rem' }}>Family Identification</h3>
                        <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>Share this code with your children so they can log in</p>
                        <div style={{ 
                            fontSize: '3rem', 
                            fontWeight: '900', 
                            color: 'var(--text)',
                            letterSpacing: '0.4rem',
                            background: 'var(--surface)',
                            padding: '1.5rem 2.5rem',
                            borderRadius: '0.75rem',
                            display: 'inline-block',
                            border: '3px solid var(--primary)',
                            boxShadow: 'var(--shadow-lg)'
                        }}>
                            {user.family_code}
                        </div>
                    </div>
                    <div className="grid">
                        <div className="card">
                            <h3>Your Children</h3>
                            <ul>
                                {children.length > 0 ? children.map(child => (
                                    <li key={child.id} style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <span>{child.name} - ₵{child.total_coins}</span>
                                        <button onClick={() => { setSelectedChild(child); fetchTasks(child.id); setView('child-detail'); }}>View Tasks</button>
                                    </li>
                                )) : (
                                    <li style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No child profiles yet.</li>
                                )}
                            </ul>
                        </div>
                        <div className="card">
                            <h3>Pending Redemptions</h3>
                            <ul>
                                {redemptions.filter(r => r.status === 'pending').length > 0 ? redemptions.filter(r => r.status === 'pending').map(r => (
                                    <li key={r.id} style={{ marginBottom: '1rem' }}>
                                        <p><strong>{r.child_name}</strong> wants <strong>{r.reward_title}</strong> (₵{r.coin_cost})</p>
                                        <button onClick={() => handleApproveRedemption(r.id)} style={{ marginTop: '0.5rem' }}>Approve</button>
                                    </li>
                                )) : (
                                    <li style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No pending requests.</li>
                                )}
                            </ul>
                        </div>
                    </div>
                </div>
            )}

            {view === 'add-child' && (
                <div className="card" style={{ maxWidth: '400px' }}>
                    <h3>Add Child Profile</h3>
                    <form onSubmit={handleAddChild}>
                        <input name="name" placeholder="Name" required />
                        <input name="pin" type="password" placeholder="PIN" required />
                        <button type="submit">Create Profile</button>
                    </form>
                </div>
            )}

            {view === 'add-reward' && (
                <div className="card" style={{ maxWidth: '400px' }}>
                    <h3>Add New Reward</h3>
                    <form onSubmit={handleAddReward}>
                        <input name="title" placeholder="Reward Title (e.g., 1 hour TV)" required />
                        <input name="coins" type="number" placeholder="Coin Cost" required />
                        
                        <div style={{ marginBottom: '1rem' }}>
                            <p style={{ marginBottom: '0.5rem', fontSize: '0.875rem' }}>Select Icon:</p>
                            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                                {REWARD_ICONS.map(icon => (
                                    <img 
                                        key={icon.url}
                                        src={icon.url} 
                                        alt={icon.name}
                                        onClick={() => setSelectedIcon(icon.url)}
                                        style={{ 
                                            width: '40px', 
                                            height: '40px', 
                                            cursor: 'pointer',
                                            padding: '4px',
                                            borderRadius: '8px',
                                            border: selectedIcon === icon.url ? '2px solid var(--primary)' : '1px solid var(--border)',
                                            background: 'white'
                                        }}
                                    />
                                ))}
                            </div>
                        </div>

                        <button type="submit">Add Reward</button>
                    </form>
                </div>
            )}

            {view === 'child-detail' && selectedChild && (
                <div className="animate-fade-in">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                        <h2>{selectedChild.name}'s Tasks</h2>
                        <button onClick={() => setView('add-task')}>+ Assign Task</button>
                    </div>
                    <div className="grid">
                        {tasks.length > 0 ? tasks.map(task => (
                            <div key={task.id} className="card">
                                <h3>{task.title}</h3>
                                <p>{task.description}</p>
                                <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span className="badge badge-warning">₵{task.coins}</span>
                                    <span className={`badge ${task.status === 'completed' ? 'badge-success' : 'badge-danger'}`}>{task.status}</span>
                                </div>
                            </div>
                        )) : (
                            <div className="card" style={{ gridColumn: '1 / -1', textAlign: 'center' }}>
                                <p style={{ color: 'var(--text-muted)' }}>No tasks assigned yet.</p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {view === 'add-task' && (
                <div className="card" style={{ maxWidth: '400px' }}>
                    <h3>Assign Task to {selectedChild.name}</h3>
                    <form onSubmit={handleAddTask}>
                        <input name="title" placeholder="Task Title" required />
                        <input name="description" placeholder="Description" required />
                        <input name="coins" type="number" placeholder="Coin Reward" required />
                        <button type="submit">Assign Task</button>
                    </form>
                </div>
            )}
        </div>
    );
};

export default ParentDashboard;
