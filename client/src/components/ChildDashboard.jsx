import React, { useState, useEffect } from 'react';
import { api } from '../api';
import confetti from 'canvas-confetti';

const ChildDashboard = ({ user }) => {
    const [tasks, setTasks] = useState([]);
    const [rewards, setRewards] = useState([]);
    const [childInfo, setChildInfo] = useState(user);

    useEffect(() => {
        fetchTasks();
        fetchRewards();
        fetchChildInfo();
    }, []);

    const fetchTasks = async () => {
        try {
            const data = await api.get('/child/tasks');
            setTasks(data);
        } catch (err) { console.error(err); }
    };

    const fetchRewards = async () => {
        try {
            const data = await api.get('/parent/rewards'); // Re-using parent rewards for now or could have child specific view
            setRewards(data);
        } catch (err) { console.error(err); }
    };

    const fetchChildInfo = async () => {
        // We can get updated info from the parent children list or separate route
        // For simplicity, we'll just use the user object and maybe fetch a refresh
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
            fetchChildInfo();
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
            fetchChildInfo();
        } catch (err) { console.error(err); }
    };

    return (
        <div className="animate-fade-in">
            <div className="card" style={{ marginBottom: '2rem', background: 'var(--primary)', color: 'var(--on-primary)' }}>
                <h2>Hello, {childInfo.name}!</h2>
                <p style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>Your Coins: ₵{childInfo.total_coins || 0}</p>
            </div>

            <section style={{ marginBottom: '3rem' }}>
                <h2 style={{ marginBottom: '1.5rem' }}>Your Daily Tasks</h2>
                <div className="grid">
                    {tasks.length > 0 ? tasks.filter(t => t.status === 'pending').map(task => (
                        <div key={task.id} className="card">
                            <h3>{task.title}</h3>
                            <p>{task.description}</p>
                            <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span className="badge badge-warning">₵{task.coins}</span>
                                <button onClick={() => handleComplete(task.id)}>Complete</button>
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
            </section>

            <section>
                <h2 style={{ marginBottom: '1.5rem' }}>Rewards Store</h2>
                <div className="grid">
                    {rewards.length > 0 ? rewards.map(reward => (
                        <div key={reward.id} className="card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                            {reward.image_url && (
                                <img src={reward.image_url} alt={reward.title} style={{ width: '64px', height: '64px', marginBottom: '1rem', objectFit: 'contain' }} />
                            )}
                            <h3>{reward.title}</h3>
                            <p style={{ color: 'var(--text-muted)', marginBottom: '1rem' }}>Cost: ₵{reward.coin_cost}</p>
                            <button 
                                onClick={() => handleRedeem(reward.id)} 
                                disabled={childInfo.total_coins < reward.coin_cost}
                                style={{ width: '100%' }}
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
        </div>
    );
};

export default ChildDashboard;
