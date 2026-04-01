import React, { useState, useEffect } from 'react';
import { api } from '../api';
import confetti from 'canvas-confetti';

const CHILD_AVATARS = [
    { name: 'Bear', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Bear' },
    { name: 'Cat', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Cat' },
    { name: 'Dog', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Dog' },
    { name: 'Rabbit', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Rabbit' },
    { name: 'Fox', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Fox' },
    { name: 'Panda', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Panda' },
    { name: 'Lion', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Lion' },
    { name: 'Tiger', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Tiger' },
    { name: 'Koala', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Koala' },
    { name: 'Penguin', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Penguin' },
    { name: 'Monkey', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Monkey' },
    { name: 'Owl', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Owl' }
];

const ChildDashboard = ({ user, setUser, activeTab, handleLogout }) => {
    const [tasks, setTasks] = useState([]);
    const [rewards, setRewards] = useState([]);
    const [childInfo, setChildInfo] = useState(user);
    const [selectedAvatar, setSelectedAvatar] = useState(user.avatar_url || CHILD_AVATARS[0].url);
    const [profileMessage, setProfileMessage] = useState('');

    useEffect(() => {
        fetchTasks();
        fetchRewards();
    }, []);

    useEffect(() => {
        // Sync with parent user state
        setChildInfo(user);
        setSelectedAvatar(user.avatar_url || CHILD_AVATARS[0].url);
    }, [user]);

    const fetchTasks = async () => {
        try {
            const data = await api.get('/child/tasks');
            setTasks(data);
        } catch (err) { console.error(err); }
    };

    const fetchRewards = async () => {
        try {
            const data = await api.get('/parent/rewards');
            setRewards(data);
        } catch (err) { console.error(err); }
    };

    const handleComplete = async (taskId) => {
        try {
            await api.post(`/child/tasks/${taskId}/complete`);
            confetti({
                particleCount: 150,
                spread: 70,
                origin: { y: 0.6 },
                colors: ['#3b82f6', '#ef4444', '#f59e0b', '#10b981', '#8b5cf6']
            });
            fetchTasks();
            const res = await api.get('/api/child/login'); // Not real, just refresh coins
            // For MVP, we'll just update local coins since we know childId and sum
            const task = tasks.find(t => t.id === taskId);
            const updatedChild = { ...childInfo, total_coins: (childInfo.total_coins || 0) + task.coins };
            setChildInfo(updatedChild);
            setUser(updatedChild);
            localStorage.setItem('user', JSON.stringify(updatedChild));
        } catch (err) { console.error(err); }
    };

    const handleRedeem = async (rewardId) => {
        try {
            await api.post('/child/redeem', { reward_id: rewardId });
            confetti({
                particleCount: 100,
                startVelocity: 30,
                spread: 360,
                origin: { y: 0.5 },
                shapes: ['circle', 'square']
            });
            fetchRewards();
            // Update local coin state
            const reward = rewards.find(r => r.id === rewardId);
            const updatedChild = { ...childInfo, total_coins: (childInfo.total_coins || 0) - reward.coin_cost };
            setChildInfo(updatedChild);
            setUser(updatedChild);
            localStorage.setItem('user', JSON.stringify(updatedChild));
        } catch (err) { console.error(err); }
    };

    const handleUpdateProfile = async (e) => {
        e.preventDefault();
        const form = e.target;
        try {
            await api.put('/child/profile', {
                pin: form.pin.value,
                avatar_url: selectedAvatar
            });
            const updatedUser = { ...childInfo, pin: form.pin.value, avatar_url: selectedAvatar };
            setUser(updatedUser);
            localStorage.setItem('user', JSON.stringify(updatedUser));
            setProfileMessage('Profile updated successfully!');
            setTimeout(() => setProfileMessage(''), 3000);
        } catch (err) {
            setProfileMessage('Failed to update profile');
        }
    };

    return (
        <div className="animate-fade-in">
            <div className="card" style={{ marginBottom: '2rem', background: 'var(--primary)', color: 'var(--on-primary)', borderRadius: '1.5rem', padding: '1.5rem', display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
                <img 
                    src={childInfo.avatar_url || 'https://api.dicebear.com/7.x/adventurer/svg?seed=Bear'} 
                    alt="avatar" 
                    style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'rgba(255,255,255,0.2)', padding: '4px' }}
                />
                <div>
                    <h2 style={{ fontSize: '1.5rem', marginBottom: '0.25rem' }}>Hello, {childInfo.name}!</h2>
                    <p style={{ fontSize: '1.25rem', fontWeight: 'bold', opacity: 0.9 }}>₵{childInfo.total_coins || 0} Coins</p>
                </div>
            </div>

            {activeTab === 'overview' && (
                <section className="animate-fade-in" style={{ marginBottom: '3rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                        <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Daily Tasks</h2>
                        <div style={{ padding: '0.4rem 0.8rem', background: 'var(--purple-light)', color: 'var(--purple)', borderRadius: '1rem', fontSize: '0.75rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            🎓 {tasks.length} Active Challenges
                        </div>
                    </div>
                    <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
                        <div style={{ width: '100px', height: '100px', borderRadius: '50%', background: 'var(--primary-light)', margin: '0 auto 1rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <img src={selectedAvatar} alt="My Avatar" style={{ width: '80px', height: '80px' }} />
                        </div>
                        <h3>{childInfo.name}</h3>
                        <p style={{ color: 'var(--text-muted)' }}>Age: {childInfo.age || 'Not set'}</p>
                    </div>
                    <div className="grid">
                        {tasks.length > 0 ? tasks.filter(t => t.status === 'pending').map(task => (
                            <div key={task.id} className="card">
                                <h3 style={{ fontSize: '1.1rem' }}>{task.title}</h3>
                                <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>{task.description}</p>
                                <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span className="badge badge-warning" style={{ fontSize: '0.8rem' }}>₵{task.coins}</span>
                                    <button onClick={() => handleComplete(task.id)} style={{ padding: '0.5rem 1rem' }}>Complete</button>
                                </div>
                            </div>
                        )) : (
                            <div className="card" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '3rem' }}>
                                <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🎉</div>
                                <h3>All tasks completed!</h3>
                                <p style={{ color: 'var(--text-muted)' }}>You've earned all your coins for today. Well done!</p>
                            </div>
                        )}
                    </div>

                    <div className="card" style={{ marginTop: '2rem', background: 'var(--surface-variant)', border: '1px dashed var(--purple-light)', textAlign: 'center' }}>
                        <h4 style={{ marginBottom: '0.5rem' }}>Ready for a Challenge?</h4>
                        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>Check the Learning tab for Timed Evaluations to earn big rewards!</p>
                        <button className="secondary" onClick={() => { /* This would ideally trigger a tab change in App.jsx but ChildDashboard doesn't have setActiveTab. App.jsx does. */ }} style={{ minHeight: 'auto', padding: '0.5rem 1.5rem', fontSize: '0.85rem' }}>
                            Go to Learning Hub →
                        </button>
                    </div>
                </section>
            )}

            {activeTab === 'rewards' && (
                <section className="animate-fade-in">
                    <h2 style={{ marginBottom: '1.5rem', fontSize: '1.25rem' }}>Rewards Store</h2>
                    <div className="grid">
                        {rewards.length > 0 ? rewards.map(reward => (
                            <div key={reward.id} className="card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                                {reward.image_url && (
                                    <img src={reward.image_url} alt={reward.title} style={{ width: '64px', height: '64px', marginBottom: '1rem', objectFit: 'contain' }} />
                                )}
                                <h3 style={{ fontSize: '1.1rem' }}>{reward.title}</h3>
                                <p style={{ color: 'var(--text-muted)', marginBottom: '1rem', fontSize: '0.9rem' }}>Cost: ₵{reward.coin_cost}</p>
                                <button 
                                    onClick={() => handleRedeem(reward.id)} 
                                    disabled={childInfo.total_coins < reward.coin_cost}
                                    style={{ width: '100%', padding: '0.5rem' }}
                                >
                                    Redeem
                                </button>
                            </div>
                        )) : (
                            <div className="card" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '3rem' }}>
                                <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>📦</div>
                                <h3>Store is empty</h3>
                                <p style={{ color: 'var(--text-muted)' }}>Ask your parents to add some cool rewards!</p>
                            </div>
                        )}
                    </div>
                </section>
            )}

            {activeTab === 'settings' && (
                <div className="animate-fade-in">
                    <h2 style={{ marginBottom: '1.5rem', fontSize: '1.25rem' }}>Profile Settings</h2>
                    <div className="card">
                        <form onSubmit={handleUpdateProfile}>
                            <div style={{ marginBottom: '1.5rem', textAlign: 'center' }}>
                                <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>Choose New Avatar</p>
                                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', justifyContent: 'center' }}>
                                    {CHILD_AVATARS.map(avatar => (
                                        <img 
                                            key={avatar.url}
                                            src={avatar.url}
                                            alt={avatar.name}
                                            onClick={() => setSelectedAvatar(avatar.url)}
                                            style={{ 
                                                width: '50px', 
                                                height: '50px', 
                                                borderRadius: '50%', 
                                                cursor: 'pointer',
                                                padding: '4px',
                                                border: selectedAvatar === avatar.url ? '3px solid var(--primary)' : '1px solid var(--border)',
                                                background: 'var(--surface)'
                                            }}
                                        />
                                    ))}
                                </div>
                            </div>
                            <div style={{ marginBottom: '1.5rem' }}>
                                <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Change PIN</label>
                                <input name="pin" type="password" defaultValue={childInfo.pin} required style={{ textAlign: 'center', fontSize: '1.2rem' }} />
                            </div>
                            <button type="submit" style={{ width: '100%' }}>Save Changes</button>
                            {profileMessage && <p style={{ textAlign: 'center', marginTop: '1rem', color: profileMessage.includes('Failed') ? 'var(--secondary)' : 'var(--primary)' }}>{profileMessage}</p>}
                        </form>
                    </div>

                    <div className="logout-container" style={{ marginTop: '2rem' }}>
                        <button onClick={handleLogout} className="logout-btn-premium" style={{ width: '100%' }}>
                        Logout Profile
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ChildDashboard;
