import React, { useState, useEffect } from 'react';
import { api } from '../api';
import { 
    LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
    BarChart, Bar, Cell,
    PieChart, Pie
} from 'recharts';

const AnalyticsDashboard = ({ user }) => {
    const [analytics, setAnalytics] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchAnalytics = async () => {
            try {
                const data = await api.get('/parent/analytics');
                setAnalytics(data);
            } catch (err) {
                console.error('Failed to fetch analytics', err);
            } finally {
                setLoading(false);
            }
        };
        fetchAnalytics();
    }, []);

    if (loading) return <div style={{ textAlign: 'center', padding: '3rem' }}>Gathering performance data...</div>;
    if (analytics.length === 0) return <div className="card" style={{ textAlign: 'center' }}>Add children profiles first to see analytics.</div>;

    // Prepare data for Coin History Line Chart
    // Combine all dates from all children to create a unified timeline
    const allDates = [...new Set(analytics.flatMap(c => c.coin_history.map(h => h.date)))].sort();
    const lineData = allDates.map(date => {
        const point = { date };
        analytics.forEach(child => {
            const history = child.coin_history.find(h => h.date === date);
            point[child.name] = history ? history.earned : 0;
        });
        return point;
    });

    // Colors for different children
    const COLORS = ['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4'];

    return (
        <div className="animate-fade-in dashboard-analytics">
            <h2 style={{ marginBottom: '2rem' }}>Family Performance</h2>

            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '2rem' }}>
                
                {/* 1. Coin Earning Trends (Last 7 Days) */}
                <div className="card" style={{ padding: '1.5rem', minHeight: '400px' }}>
                    <h3 style={{ marginBottom: '1.5rem' }}>💰 Coin Earning Trends</h3>
                    <div style={{ width: '100%', height: '300px' }}>
                        <ResponsiveContainer>
                            <LineChart data={lineData}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                                <XAxis dataKey="date" stroke="var(--text-muted)" fontSize={12} tickFormatter={(val) => val.split('-').slice(1).join('/')} />
                                <YAxis stroke="var(--text-muted)" fontSize={12} />
                                <Tooltip 
                                    contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '0.5rem' }}
                                    itemStyle={{ fontSize: '0.9rem' }}
                                />
                                <Legend />
                                {analytics.map((child, index) => (
                                    <Line 
                                        key={child.id}
                                        type="monotone" 
                                        dataKey={child.name} 
                                        stroke={COLORS[index % COLORS.length]} 
                                        strokeWidth={3}
                                        dot={{ r: 4, fill: COLORS[index % COLORS.length] }}
                                        activeDot={{ r: 6 }}
                                    />
                                ))}
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* 2. Task Completion Comparison */}
                <div className="card" style={{ padding: '1.5rem', minHeight: '400px' }}>
                    <h3 style={{ marginBottom: '1.5rem' }}>✅ Task Productivity</h3>
                    <div style={{ width: '100%', height: '300px' }}>
                        <ResponsiveContainer>
                            <BarChart data={analytics}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                                <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={12} />
                                <YAxis stroke="var(--text-muted)" fontSize={12} />
                                <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '0.5rem' }} />
                                <Legend />
                                <Bar dataKey="tasks.completed" name="Completed" fill="var(--green)" radius={[4, 4, 0, 0]} />
                                <Bar dataKey="tasks.total" name="Total Assigned" fill="var(--primary-light)" radius={[4, 4, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* 3. Evaluation Scores */}
                <div className="card" style={{ padding: '1.5rem', minHeight: '400px' }}>
                    <h3 style={{ marginBottom: '1.5rem' }}>🎓 Academic Standing</h3>
                    <div style={{ width: '100%', height: '300px' }}>
                        <ResponsiveContainer>
                            <BarChart data={analytics} layout="vertical">
                                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--border)" />
                                <XAxis type="number" domain={[0, 100]} stroke="var(--text-muted)" fontSize={12} />
                                <YAxis dataKey="name" type="category" stroke="var(--text-muted)" fontSize={12} />
                                <Tooltip 
                                    cursor={{fill: 'transparent'}}
                                    contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '0.5rem' }}
                                />
                                <Bar dataKey="evaluations.avg_score" name="Avg Score (%)" radius={[0, 4, 4, 0]}>
                                    {analytics.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* 4. Quick Stats Table */}
                <div className="card" style={{ padding: '1.5rem' }}>
                    <h3 style={{ marginBottom: '1.5rem' }}>✨ Summary Table</h3>
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                            <thead>
                                <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                                    <th style={{ padding: '1rem 0' }}>Child</th>
                                    <th>Coins</th>
                                    <th>Tasks</th>
                                    <th>Avg Score</th>
                                </tr>
                            </thead>
                            <tbody>
                                {analytics.map((c, index) => (
                                    <tr key={c.id} style={{ borderBottom: '1px solid var(--border)' }}>
                                        <td style={{ padding: '1rem 0', fontWeight: 'bold', color: COLORS[index % COLORS.length] }}>{c.name}</td>
                                        <td>{c.current_coins}₵</td>
                                        <td>{c.tasks.completed}/{c.tasks.total}</td>
                                        <td>{c.evaluations.avg_score}%</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

            </div>
        </div>
    );
};

export default AnalyticsDashboard;
