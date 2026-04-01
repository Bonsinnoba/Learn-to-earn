import React, { useState, useEffect } from 'react';
import { api } from '../api';
import AnalyticsDashboard from './AnalyticsDashboard';

const REWARD_ICONS = [
    { name: 'Gift', url: 'https://cdn-icons-png.flaticon.com/512/1169/1169905.png' },
    { name: 'Game', url: 'https://cdn-icons-png.flaticon.com/512/686/686588.png' },
    { name: 'TV', url: 'https://cdn-icons-png.flaticon.com/512/716/716429.png' },
    { name: 'Book', url: 'https://cdn-icons-png.flaticon.com/512/2702/2702134.png' },
    { name: 'Star', url: 'https://cdn-icons-png.flaticon.com/512/1828/1828884.png' }
];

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

const ParentDashboard = ({ user, activeTab, setActiveTab }) => {
    const [view, setView] = useState('overview'); // overview, add-child, edit-child, child-profile, child-detail, add-task, manage-rewards, add-reward
    const [selectedChild, setSelectedChild] = useState(null);
    const [notification, setNotification] = useState(null); // { message, type: 'success' | 'error' }
    const [children, setChildren] = useState([]);
    const [editData, setEditData] = useState({ name: '', age: 0, pin: '' });
    const [tasks, setTasks] = useState([]);
    const [rewards, setRewards] = useState([]);
    const [redemptions, setRedemptions] = useState([]);
    const [selectedIcon, setSelectedIcon] = useState(REWARD_ICONS[0].url);
    const [selectedAvatar, setSelectedAvatar] = useState(CHILD_AVATARS[0].url);
    const [showFamilyCode, setShowFamilyCode] = useState(false);

    useEffect(() => {
        fetchChildren();
        fetchRewards();
        fetchRedemptions();
    }, []);

    // Reset internal view when switching tabs (standard mobile app behavior)
    useEffect(() => {
        if (activeTab === 'overview') setView('overview');
        else if (activeTab === 'rewards') setView('manage-rewards');
        else if (activeTab === 'performance') setView('performance');
    }, [activeTab]);

    const showNotification = (message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => setNotification(null), 3000);
    };

    const fetchChildren = async () => {
        try {
            const data = await api.get('/parent/children');
            setChildren(data);
            if (selectedChild) {
                const updated = data.find(c => c.id === selectedChild.id);
                if (updated) setSelectedChild(updated);
            }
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
        try {
            const ageVal = parseInt(editData.age || 0);
            
            await api.post('/parent/children', { 
                name: editData.name, 
                pin: editData.pin,
                age: isNaN(ageVal) ? 0 : ageVal,
                avatar_url: selectedAvatar
            });
            await fetchChildren();
            showNotification('Child profile created!');
            setEditData({ name: '', age: 0, pin: '' }); // Reset
            setView('overview');
        } catch (err) {
            console.error(err);
            showNotification(err.message || 'Failed to create child profile', 'error');
        }
    };

    const handleAddTask = async (e) => {
        e.preventDefault();
        const form = e.target;
        try {
            await api.post('/parent/tasks', { 
                child_id: selectedChild.id, 
                title: form.title.value, 
                description: form.description.value, 
                coins: parseInt(form.coins.value || 0) 
            });
            await fetchTasks(selectedChild.id);
            showNotification('Task assigned successfully!');
            setView('child-detail');
        } catch (err) {
            console.error(err);
            showNotification('Failed to assign task', 'error');
        }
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

    const handleDeleteChild = async (childId) => {
        if (!window.confirm('Are you sure you want to delete this child profile? This will permanently remove all their tasks, coins, and history.')) return;
        try {
            await api.delete(`/parent/children/${childId}`);
            fetchChildren();
            setView('overview');
        } catch (err) { console.error('Failed to delete child', err); }
    };

    const handleUpdateChild = async (e) => {
        e.preventDefault();
        try {
            
            // diagnostic alert
            // alert(`SENDING: Name=${editData.name}, Age=${editData.age}, PIN=${editData.pin}`);
            
            await api.put(`/parent/children/${selectedChild.id}`, { 
                name: editData.name, 
                pin: editData.pin,
                age: parseInt(editData.age || 0),
                avatar_url: selectedAvatar
            });
            await fetchChildren();
            showNotification('Profile updated successfully!');
            setView('overview');
        } catch (err) { 
            console.error('Failed to update child', err);
            showNotification(err.message || 'Failed to update child', 'error');
        }
    };

    return (
        <div className="animate-fade-in">
            {notification && (
                <div style={{ 
                    position: 'fixed', 
                    top: '1rem', 
                    right: '1rem', 
                    padding: '1rem 2rem', 
                    borderRadius: '0.5rem', 
                    background: notification.type === 'error' ? 'var(--secondary)' : 'var(--primary)', 
                    color: 'white', 
                    zIndex: 1000,
                    boxShadow: 'var(--shadow)',
                    animation: 'fade-in 0.3s ease-out'
                }}>
                    {notification.message}
                </div>
            )}

            {view === 'child-profile' && selectedChild && (
                <div className="animate-fade-in" style={{ paddingBottom: '2rem' }}>
                    <div className="card" style={{ textAlign: 'center', position: 'relative', overflow: 'visible', marginTop: '2rem' }}>
                        <button className="secondary" onClick={() => setView('overview')} style={{ position: 'absolute', top: '-1rem', left: '0', minHeight: 'auto', padding: '0.5rem', borderRadius: '50%', width: '40px', height: '40px' }}>←</button>
                        
                        <div style={{ marginTop: '-4rem' }}>
                            <img 
                                src={selectedChild.avatar_url || CHILD_AVATARS[0].url} 
                                alt={selectedChild.name} 
                                style={{ width: '100px', height: '100px', borderRadius: '50%', background: 'var(--surface)', border: '4px solid var(--primary)', boxShadow: 'var(--shadow)' }}
                            />
                        </div>
                        <h2 style={{ marginTop: '1rem', fontSize: '1.75rem' }}>{selectedChild.name}</h2>
                        <p style={{ color: 'var(--primary)', fontWeight: 'bold', fontSize: '1.25rem', marginBottom: '0.25rem' }}>₵{selectedChild.total_coins} Coins</p>
                        <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>Age: <span style={{ fontWeight: 'bold', color: 'var(--text)' }}>{selectedChild.age ?? 'Not set'}</span> | Login PIN: <span style={{ fontWeight: 'bold', color: 'var(--text)' }}>••••</span></p>
                        
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '1rem', marginTop: '2rem' }}>
                            <button onClick={() => { fetchTasks(selectedChild.id); setView('child-detail'); }} style={{ padding: '1.25rem' }}>Manage Tasks</button>
                            <button onClick={() => { 
                                setSelectedAvatar(selectedChild.avatar_url || CHILD_AVATARS[0].url); 
                                setEditData({ name: selectedChild.name, age: selectedChild.age, pin: '' }); // Don't pre-fill hashed PIN
                                setView('edit-child'); 
                            }} className="secondary" style={{ padding: '1rem' }}>Edit Profile</button>
                            <button onClick={() => handleDeleteChild(selectedChild.id)} className="secondary" style={{ color: 'var(--secondary)', borderColor: 'var(--secondary)', padding: '1rem' }}>Delete Profile</button>
                        </div>
                    </div>
                </div>
            )}

            {view === 'edit-child' && selectedChild && (
                <div className="card" style={{ maxWidth: '400px', margin: '0 auto' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                        <h3>Edit Child Profile</h3>
                        <button className="secondary" onClick={() => setView('child-profile')} style={{ minHeight: 'auto', padding: '0.5rem' }}>✕</button>
                    </div>
                    <form key={selectedChild.id} onSubmit={handleUpdateChild}>
                        <div style={{ marginBottom: '1.5rem', textAlign: 'center' }}>
                            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>Choose Avatar</p>
                            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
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
                        <div style={{ marginBottom: '1rem' }}>
                            <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Child's Name (Optional)</label>
                            <input value={editData.name} onChange={e => setEditData({...editData, name: e.target.value})} placeholder="Name" />
                        </div>
                        <div style={{ marginBottom: '1rem' }}>
                            <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Age (Optional)</label>
                            <input type="number" value={editData.age || ''} onChange={e => setEditData({...editData, age: e.target.value})} placeholder="Age" min="0" max="99" />
                        </div>
                        <div style={{ marginBottom: '1.5rem' }}>
                            <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Login PIN (Leave blank to keep current)</label>
                            <input type="password" value={editData.pin} onChange={e => setEditData({...editData, pin: e.target.value})} placeholder="Enter new PIN" maxLength={4} />
                        </div>
                        <button type="submit" style={{ width: '100%' }}>Save Changes</button>
                    </form>
                </div>
            )}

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
                    <div className="card" style={{ marginBottom: '1.5rem', textAlign: 'center', background: 'var(--surface-variant)', border: '1px solid var(--primary-light)' }}>
                        <h3 style={{ fontSize: '1rem', marginBottom: '0.25rem' }}>Family Identification</h3>
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '1rem' }}>Share this code with your children to log in</p>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                            <div style={{ 
                                fontSize: '2rem', 
                                fontWeight: '900', 
                                color: 'var(--text)',
                                letterSpacing: '0.2rem',
                                background: 'var(--surface)',
                                padding: '1rem 2rem',
                                borderRadius: '1rem',
                                display: 'inline-block',
                                border: '2px solid var(--border)',
                                boxShadow: 'var(--shadow)'
                            }}>
                                {showFamilyCode ? (user.family_code || '........') : '••••••••'}
                            </div>
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                                <button onClick={() => setShowFamilyCode(!showFamilyCode)} className="secondary" style={{ padding: '0.75rem 1.5rem', minHeight: 'auto' }}>
                                    {showFamilyCode ? 'Hide' : 'Show'}
                                </button>
                                <button onClick={() => { navigator.clipboard.writeText(user.family_code); showNotification('Code copied to clipboard!'); }} className="secondary" style={{ padding: '0.75rem 1.5rem', minHeight: 'auto' }}>
                                    Copy
                                </button>
                            </div>
                        </div>
                        <p style={{ color: 'var(--error, #e74c3c)', fontSize: '0.75rem', marginTop: '1rem', fontWeight: 'bold' }}>⚠️ Anyone with this code can access your family's profiles. Keep it safe!</p>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                        <h3 style={{ margin: 0 }}>Children Profiles</h3>
                        <button className="secondary" onClick={() => { setSelectedAvatar(CHILD_AVATARS[0].url); setView('add-child'); }} style={{ minHeight: 'auto', padding: '0.25rem 0.5rem', fontSize: '0.8rem' }}>+ Create Profile</button>
                    </div>

                    <div className="grid">
                        {children.length > 0 ? children.map(child => (
                            <div 
                                key={child.id} 
                                className="card" 
                                onClick={() => { setSelectedChild(child); setView('child-profile'); }}
                                style={{ textAlign: 'center', cursor: 'pointer', transition: 'transform 0.2s' }}
                            >
                                <img 
                                    src={child.avatar_url || CHILD_AVATARS[0].url} 
                                    alt={child.name} 
                                    style={{ width: '80px', height: '80px', borderRadius: '50%', marginBottom: '1rem', background: 'var(--surface)', border: '2px solid var(--border)' }}
                                />
                                <h4 style={{ fontSize: '1.1rem', marginBottom: '0.25rem' }}>{child.name}</h4>
                                <p style={{ margin: '0.25rem 0', color: 'var(--text-muted)', fontSize: '0.85rem' }}>Age: {child.age ?? 'Not set'}</p>
                                <div className="badge badge-primary">₵{child.total_coins}</div>
                            </div>
                        )) : (
                            <div className="card" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '3rem' }}>
                                <p style={{ color: 'var(--text-muted)' }}>No child profiles yet.</p>
                            </div>
                        )}
                    </div>

                    {redemptions.filter(r => r.status === 'pending').length > 0 && (
                        <div className="card" style={{ marginTop: '2rem', borderColor: 'var(--primary)' }}>
                            <h3>Pending Redemptions</h3>
                            <ul>
                                {redemptions.filter(r => r.status === 'pending').map(r => (
                                    <li key={r.id} style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <p><strong>{r.child_name}</strong> wants <strong>{r.reward_title}</strong> (₵{r.coin_cost})</p>
                                        <button onClick={() => handleApproveRedemption(r.id)} className="secondary" style={{ minHeight: 'auto', padding: '0.4rem 0.8rem' }}>Approve</button>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    <div className="card" style={{ marginTop: '1.5rem', borderColor: 'var(--purple-light)', background: 'rgba(147, 51, 234, 0.03)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                            <h3 style={{ margin: 0 }}>Academic Monitoring</h3>
                            <button className="secondary" onClick={() => setActiveTab('learning')} style={{ minHeight: 'auto', padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}>View All →</button>
                        </div>
                        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1.5rem' }}>Track progress and review child submissions.</p>
                        
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                            <div className="card" style={{ padding: '1rem', textAlign: 'center', background: 'var(--surface)' }}>
                                <div style={{ fontSize: '1.5rem', marginBottom: '0.25rem' }}>📝</div>
                                <div style={{ fontWeight: 'bold', fontSize: '1.2rem' }}>{redemptions.length}</div>
                                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Materials</div>
                            </div>
                            <div className="card" style={{ padding: '1rem', textAlign: 'center', background: 'var(--surface)' }}>
                                <div style={{ fontSize: '1.5rem', marginBottom: '0.25rem' }}>🎓</div>
                                <div style={{ fontWeight: 'bold', fontSize: '1.2rem' }}>{redemptions.filter(r => r.status === 'pending').length}</div>
                                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Pending Reviews</div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {view === 'add-child' && (
                <div className="card" style={{ maxWidth: '400px', margin: '0 auto' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                        <h3>Add Child Profile</h3>
                        <button className="secondary" onClick={() => setView('overview')} style={{ minHeight: 'auto', padding: '0.5rem' }}>✕</button>
                    </div>
                    <form onSubmit={handleAddChild}>
                        <div style={{ marginBottom: '1.5rem', textAlign: 'center' }}>
                            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>Choose Avatar</p>
                            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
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
                        <div style={{ marginBottom: '1rem' }}>
                            <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Child's Name (Optional)</label>
                            <input value={editData.name} onChange={e => setEditData({...editData, name: e.target.value})} placeholder="Name" />
                        </div>
                        <div style={{ marginBottom: '1rem' }}>
                            <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Login PIN (Default: 0000)</label>
                            <input type="password" value={editData.pin} onChange={e => setEditData({...editData, pin: e.target.value})} placeholder="PIN" maxLength={4} />
                        </div>
                        <div style={{ marginBottom: '1rem' }}>
                            <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Age (Optional)</label>
                            <input type="number" value={editData.age || ''} onChange={e => setEditData({...editData, age: e.target.value})} placeholder="Age" min="0" max="99" />
                        </div>
                        <button type="submit" style={{ width: '100%', marginTop: '1rem' }}>Create Profile</button>
                    </form>
                </div>
            )}

            {view === 'add-reward' && (
                <div className="card" style={{ maxWidth: '400px', margin: '0 auto' }}>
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
                        <button type="button" className="secondary" onClick={() => setView('manage-rewards')} style={{ width: '100%', marginTop: '0.5rem' }}>Cancel</button>
                    </form>
                </div>
            )}

            {view === 'child-detail' && selectedChild && (
                <div className="animate-fade-in">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                            <button className="secondary" onClick={() => setView('child-profile')} style={{ minHeight: 'auto', padding: '0.5rem', borderRadius: '50%', width: '36px', height: '36px' }}>←</button>
                            <h2 style={{ margin: 0 }}>{selectedChild.name}'s Tasks</h2>
                        </div>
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
                            <div className="card" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '3rem' }}>
                                <p style={{ color: 'var(--text-muted)' }}>No tasks assigned yet.</p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {view === 'add-task' && (
                <div className="card" style={{ maxWidth: '400px', margin: '0 auto' }}>
                    <h3>Assign Task to {selectedChild.name}</h3>
                    <form onSubmit={handleAddTask}>
                        <input name="title" placeholder="Task Title" required />
                        <input name="description" placeholder="Description" required />
                        <input name="coins" type="number" placeholder="Coin Reward" required />
                        <button type="submit" style={{ width: '100%', marginTop: '1rem' }}>Assign Task</button>
                        <button type="button" className="secondary" onClick={() => setView('child-detail')} style={{ width: '100%', marginTop: '0.5rem' }}>Cancel</button>
                    </form>
                </div>
            )}
        </div>
    );
};

export default ParentDashboard;
