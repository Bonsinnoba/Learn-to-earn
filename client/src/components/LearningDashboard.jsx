import React, { useState, useEffect } from 'react';
import { api } from '../api';
import confetti from 'canvas-confetti';
import EvaluationSystem from './EvaluationSystem';
import { syncService } from '../services/syncService';

const LearningDashboard = ({ user }) => {
    const [materials, setMaterials] = useState([]);
    const [view, setView] = useState('list'); // list, add-material, study-marketplace, requests
    const [loading, setLoading] = useState(true);
    const [syncing, setSyncing] = useState(false);
    const [purchaseRequests, setPurchaseRequests] = useState([]);

    useEffect(() => {
        const init = async () => {
            setSyncing(true);
            const updated = await syncService.performSync(user);
            await fetchMaterials();
            if (user.role === 'parent') fetchPurchaseRequests();
            setSyncing(false);
        };
        init();
    }, []);

    const fetchMaterials = async () => {
        try {
            setLoading(true);
            const data = await api.get('/learning');
            setMaterials(data);
        } catch (err) {
            console.error('Failed to fetch materials', err);
        } finally {
            setLoading(false);
        }
    };

    const fetchPurchaseRequests = async () => {
        try {
            const data = await api.get('/parent/purchase-requests');
            setPurchaseRequests(data);
        } catch (err) { console.error(err); }
    };

    const handleRequestPurchase = async (materialId) => {
        try {
            await api.post('/child/request-purchase', { materialId });
            alert('Request sent to parent!');
            fetchMaterials();
        } catch (err) { alert('Failed to send request'); }
    };

    const handleActionRequest = async (requestId, action) => {
        try {
            await api.post(`/parent/purchase-requests/${requestId}/${action}`);
            if (action === 'approve') confetti({ particleCount: 150, spread: 70, origin: { y: 0.6 } });
            fetchPurchaseRequests();
            fetchMaterials();
        } catch (err) { alert(`Failed to ${action} request`); }
    };

    const handleAddMaterial = async (e) => {
        e.preventDefault();
        const form = e.target;
        try {
            await api.post('/learning', {
                title: form.title.value,
                description: form.description.value,
                type: form.type.value,
                url: form.url.value,
                price: parseInt(form.price?.value || 0),
                min_age: parseInt(form.min_age?.value || 0),
                max_age: parseInt(form.max_age?.value || 18),
                tags: form.tags.value
            });
            fetchMaterials();
            setView('list');
        } catch (err) { alert('Failed to create material'); }
    };

    const handleDelete = async (id) => {
        if (!window.confirm('Are you sure you want to delete this material?')) return;
        try {
            await api.delete(`/learning/${id}`);
            fetchMaterials();
        } catch (err) { alert('Failed to delete material'); }
    };

    const handleComplete = async (id) => {
        try {
            await api.post(`/learning/${id}/complete`);
            confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
            fetchMaterials();
        } catch (err) { alert('Failed to mark as completed'); }
    };

    const handleBuy = async (id) => {
        try {
            await api.post(`/learning/${id}/buy`);
            confetti({ particleCount: 150, spread: 100, origin: { y: 0.6 } });
            fetchMaterials();
        } catch (err) { alert('Failed to purchase material'); }
    };

    const MaterialCard = ({ material }) => (
        <div className="card animate-fade-in" style={{ position: 'relative', opacity: material.locked ? 0.8 : 1 }}>
            {material.locked && (
                <div style={{ position: 'absolute', top: '10px', right: '10px', background: 'var(--secondary)', color: 'white', padding: '0.2rem 0.5rem', borderRadius: '0.5rem', fontSize: '0.65rem', fontWeight: 'bold', zIndex: 10 }}>
                    LOCKED 🔒
                </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
                <span className="badge" style={{ 
                    background: material.type === 'exam' ? 'var(--secondary)' : 
                                material.type === 'study' ? 'var(--primary)' : 'var(--green)',
                    color: 'white',
                    fontSize: '0.7rem'
                }}>
                    {material.type.toUpperCase()}
                </span>
                {user.role === 'parent' && (
                    <button onClick={() => handleDelete(material.id)} className="secondary" style={{ minHeight: 'auto', padding: '0.25rem 0.5rem', color: 'var(--secondary)', borderColor: 'var(--secondary)' }}>
                        Delete
                    </button>
                )}
            </div>
            <h3 style={{ fontSize: '1.1rem', marginBottom: '0.5rem' }}>{material.title}</h3>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>{material.description}</p>
            
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
                {material.tags?.split(',').map(tag => (
                    <span key={tag} style={{ fontSize: '0.7rem', color: 'var(--primary)', fontWeight: '600' }}>#{tag.trim()}</span>
                ))}
            </div>

            {material.locked ? (
                <div style={{ textAlign: 'center', padding: '1rem', background: 'rgba(0,0,0,0.03)', borderRadius: '0.5rem' }}>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>This material needs to be unlocked by a parent.</p>
                    <button onClick={() => handleRequestPurchase(material.id)} className="secondary" style={{ width: '100%' }}>Request Purchase</button>
                </div>
            ) : (
                <>
                    {material.url && (
                        <a href={material.url} target="_blank" rel="noopener noreferrer" style={{ 
                            display: 'block', 
                            padding: '0.75rem', 
                            background: 'var(--surface-variant)', 
                            borderRadius: '0.5rem', 
                            textAlign: 'center',
                            textDecoration: 'none',
                            color: 'var(--primary)',
                            fontWeight: 'bold',
                            fontSize: '0.9rem',
                            marginBottom: '1rem'
                        }}>
                            View Material ↗
                        </a>
                    )}

                    {user.role === 'child' && (
                        <button 
                            onClick={() => handleComplete(material.id)} 
                            disabled={material.status === 'completed'}
                            style={{ width: '100%', opacity: material.status === 'completed' ? 0.5 : 1 }}
                        >
                            {material.status === 'completed' ? '✅ Completed' : 'Mark as Done'}
                        </button>
                    )}
                </>
            )}
        </div>
    );

    return (
        <div className="animate-fade-in" style={{ position: 'relative' }}>
            {syncing && (
                <div style={{ position: 'absolute', top: '-30px', left: '50%', transform: 'translateX(-50%)', background: 'var(--primary)', color: 'white', padding: '0.2rem 1rem', borderRadius: '1rem', fontSize: '0.7rem', fontWeight: 'bold', zIndex: 1000, boxShadow: 'var(--shadow)' }}>
                    Syncing content...
                </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.5rem', gap: '10px', alignItems: 'center' }}>
                <div style={{ display: 'flex', gap: '10px', background: 'var(--surface-variant)', padding: '0.4rem', borderRadius: '1rem' }}>
                    <button className={view === 'list' ? '' : 'secondary'} onClick={() => setView('list')}>My Hub</button>
                    <button className={view === 'evaluations' ? '' : 'secondary'} onClick={() => setView('evaluations')}>Evaluations</button>
                    {user.role === 'parent' && (
                        <>
                            <button className={view === 'study-marketplace' ? '' : 'secondary'} onClick={() => setView('study-marketplace')}>Store</button>
                            <button className={view === 'requests' ? '' : 'secondary'} onClick={() => setView('requests')}>
                                Requests {purchaseRequests.length > 0 && <span style={{ background: 'var(--secondary)', color: 'white', borderRadius: '50%', padding: '0 5px', fontSize: '0.7rem' }}>{purchaseRequests.length}</span>}
                            </button>
                        </>
                    )}
                </div>
                {user.role === 'parent' && (
                    <button 
                        onClick={() => { setSyncing(true); syncService.performSync(user).then(() => { setSyncing(false); fetchMaterials(); }); }}
                        className="secondary" 
                        style={{ minHeight: 'auto', padding: '0.5rem 1rem', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                        disabled={syncing}
                    >
                        {syncing ? '⌛ Syncing...' : '🔄 Sync Cloud'}
                    </button>
                )}
            </div>

            {view === 'requests' && user.role === 'parent' && (
                <div className="animate-fade-in">
                    <h2 style={{ marginBottom: '1.5rem' }}>Purchase Requests</h2>
                    <div className="grid">
                        {purchaseRequests.length > 0 ? purchaseRequests.map(req => (
                            <div key={req.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <div>
                                    <h3 style={{ fontSize: '1rem' }}>{req.material_title}</h3>
                                    <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Requested by: <strong>{req.child_name}</strong> • Price: ₵{req.price || 0}</p>
                                </div>
                                <div style={{ display: 'flex', gap: '10px' }}>
                                    <button onClick={() => handleActionRequest(req.id, 'approve')} style={{ padding: '0.5rem 1rem', minHeight: 'auto' }}>Approve</button>
                                    <button onClick={() => handleActionRequest(req.id, 'reject')} className="secondary" style={{ padding: '0.5rem 1rem', minHeight: 'auto', borderColor: 'var(--secondary)', color: 'var(--secondary)' }}>Reject</button>
                                </div>
                            </div>
                        )) : (
                            <div className="card" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '3rem' }}>
                                <p style={{ color: 'var(--text-muted)' }}>No pending purchase requests.</p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {user.role === 'parent' && view === 'list' && (
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '2rem' }}>
                    <button onClick={() => setView('add-material')} style={{ background: 'var(--primary)', color: 'white', padding: '0.6rem 2rem' }}>
                        + Add New Material
                    </button>
                </div>
            )}

            {view === 'evaluations' && (
                <EvaluationSystem user={user} />
            )}

            {view === 'add-material' && (
                <div className="card animate-fade-in" style={{ maxWidth: '500px', margin: '0 auto' }}>
                    <h3>Create Learning Material</h3>
                    <form onSubmit={handleAddMaterial}>
                        <div style={{ marginBottom: '1rem' }}>
                            <label>Title</label>
                            <input name="title" placeholder="e.g., Mathematics Exam Prep" required />
                        </div>
                        <div style={{ marginBottom: '1rem' }}>
                            <label>Description</label>
                            <input name="description" placeholder="Short summary" required />
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px', marginBottom: '1rem' }}>
                            <div>
                                <label>Min Age</label>
                                <input name="min_age" type="number" defaultValue="0" min="0" required />
                            </div>
                            <div>
                                <label>Max Age</label>
                                <input name="max_age" type="number" defaultValue="18" min="0" required />
                            </div>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px', marginBottom: '1rem' }}>
                            <div>
                                <label>Category</label>
                                <select name="type">
                                    <option value="study">Study</option>
                                    <option value="exam">Exam</option>
                                    <option value="task">Curriculum</option>
                                </select>
                            </div>
                            <div>
                                <label>Price (Coins)</label>
                                <input name="price" type="number" defaultValue="0" min="0" />
                            </div>
                        </div>
                        <div style={{ marginBottom: '1.5rem' }}>
                            <label>Tags (Comma separated)</label>
                            <input name="tags" placeholder="Math, Grade 5, Final" />
                        </div>
                        <div style={{ display: 'flex', gap: '1rem' }}>
                            <button type="submit" style={{ flex: 1 }}>Create</button>
                            <button type="button" className="secondary" onClick={() => setView('list')} style={{ flex: 1 }}>Cancel</button>
                        </div>
                    </form>
                </div>
            )}

            {view === 'study-marketplace' && (
                <div className="animate-fade-in">
                    <h2 style={{ marginBottom: '1rem' }}>Study Marketplace</h2>
                    <p style={{ color: 'var(--text-muted)', marginBottom: '2rem' }}>Buy premium studying materials for your children.</p>
                    <div className="grid">
                        {materials.filter(m => m.is_purchased === 0).length > 0 ? (
                            materials.filter(m => m.is_purchased === 0).map(m => (
                                <div key={m.id} className="card" style={{ textAlign: 'center' }}>
                                    <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>{m.type === 'exam' ? '📝' : m.type === 'study' ? '📖' : '🎯'}</div>
                                    <h3>{m.title}</h3>
                                    <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', margin: '0.5rem 0' }}>{m.description}</p>
                                    <p style={{ fontWeight: 'bold', color: 'var(--primary)', margin: '0.5rem 0' }}>₵{m.price || 25}</p>
                                    <button onClick={() => handleBuy(m.id)} style={{ width: '100%' }}>Buy Now</button>
                                </div>
                            ))
                        ) : (
                            <div className="card" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '3rem' }}>
                                <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>📚</div>
                                <h3>No learning materials available for your age.</h3>
                                <p style={{ color: 'var(--text-muted)' }}>Check back later or ask your parent to add new content for age {user.age || '?'}.</p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {view === 'list' && (
                <div>
                    {loading ? (
                        <p style={{ textAlign: 'center' }}>Loading Materials...</p>
                    ) : (
                        <div className="grid">
                            {materials.filter(m => m.is_purchased === 1).length > 0 ? (
                                materials.filter(m => m.is_purchased === 1).map(m => (
                                    <MaterialCard key={m.id} material={m} />
                                ))
                            ) : (
                                <div className="card" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '3rem' }}>
                                    <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>📖</div>
                                    <h3>No Learning Materials</h3>
                                    <p style={{ color: 'var(--text-muted)' }}>{user.role === 'parent' ? 'Start by creating your first material or check the Store!' : 'Your parent hasn\'t added any study materials yet.'}</p>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default LearningDashboard;
