import React, { useState, useEffect } from 'react';
import { api } from '../api';
import confetti from 'canvas-confetti';

const EvaluationSystem = ({ user }) => {
    const [evaluations, setEvaluations] = useState([]);
    const [submissions, setSubmissions] = useState([]);
    const [view, setView] = useState('list'); // list, create, take, review
    const [selectedSubmission, setSelectedSubmission] = useState(null);
    const [reviewQuestions, setReviewQuestions] = useState([]);
    const [selectedEval, setSelectedEval] = useState(null);
    const [currentQuestions, setCurrentQuestions] = useState([]);
    const [answers, setAnswers] = useState({});
    const [timeLeft, setTimeLeft] = useState(0);
    const [startTime, setStartTime] = useState(null);

    const [selectedResult, setSelectedResult] = useState(null);
    const [resultQuestions, setResultQuestions] = useState([]);
    const [newEvalQuestions, setNewEvalQuestions] = useState([{ question_text: '', options: ['', '', '', ''], correct_answer: '' }]);

    useEffect(() => {
        fetchEvaluations();
        if (user.role === 'parent') fetchSubmissions();
    }, []);

    const fetchEvaluations = async () => {
        const data = await api.get('/evaluations');
        setEvaluations(data);
    };

    const fetchSubmissions = async () => {
        const data = await api.get('/parent/submissions');
        setSubmissions(data);
    };

    const handleCreateEval = async (e) => {
        e.preventDefault();
        const form = e.target;
        
        await api.post('/evaluations', {
            title: form.title.value,
            description: form.description.value,
            duration_minutes: parseInt(form.duration.value),
            reward_coins: parseInt(form.reward.value),
            min_age: parseInt(form.min_age?.value || 0),
            max_age: parseInt(form.max_age?.value || 18),
            questions: newEvalQuestions
        });
        fetchEvaluations();
        setView('list');
        setNewEvalQuestions([{ question_text: '', options: ['', '', '', ''], correct_answer: '' }]); // Reset
    };

    const handleDeleteEval = async (id) => {
        if (!window.confirm('Are you sure you want to delete this evaluation? All questions and submissions will be lost.')) return;
        try {
            await api.delete(`/evaluations/${id}`);
            fetchEvaluations();
        } catch (err) { alert('Failed to delete evaluation'); }
    };

    const addQuestionField = () => {
        setNewEvalQuestions([...newEvalQuestions, { question_text: '', options: ['', '', '', ''], correct_answer: '' }]);
    };

    const updateQuestion = (index, field, value, optIndex = null) => {
        const updated = [...newEvalQuestions];
        if (optIndex !== null) {
            updated[index].options[optIndex] = value;
        } else {
            updated[index][field] = value;
        }
        setNewEvalQuestions(updated);
    };

    const startEvaluation = async (evalId) => {
        const data = await api.get(`/evaluations/${evalId}`);
        setSelectedEval(data);
        setCurrentQuestions(data.questions || []);
        setTimeLeft((data.duration_minutes || 0) * 60);
        setStartTime(Date.now());
        setAnswers({});
        setView('take');
    };

    const openReview = async (sub) => {
        const data = await api.get(`/evaluations/${sub.evaluation_id}`);
        setReviewQuestions(data.questions || []);
        setSelectedSubmission(sub);
        setView('review');
    };

    const openResult = async (sub) => {
        const data = await api.get(`/evaluations/${sub.evaluation_id}`);
        setResultQuestions(data.questions || []);
        setSelectedResult(sub);
        setView('result');
    };

    useEffect(() => {
        if (view === 'take' && timeLeft > 0) {
            const timer = setInterval(() => setTimeLeft(prev => prev - 1), 1000);
            return () => clearInterval(timer);
        } else if (view === 'take' && timeLeft === 0) {
            submitEvaluation();
        }
    }, [view, timeLeft]);

    const submitEvaluation = async () => {
        const timeSpent = Math.floor((Date.now() - startTime) / 1000);
        let score = 0;
        currentQuestions.forEach((q, idx) => {
            if (answers[q.id] === q.correct_answer) score++;
        });

        await api.post(`/evaluations/${selectedEval.id}/submit`, {
            answers,
            time_spent_seconds: timeSpent,
            score
        });
        setView('list');
        fetchEvaluations();
        alert('Evaluation submitted for parent review!');
    };

    const handleApprove = async (e) => {
        e.preventDefault();
        const form = e.target;
        await api.post(`/parent/submissions/${selectedSubmission.id}/approve`, {
            score: parseInt(form.score.value),
            parent_notes: form.notes.value
        });
        confetti({ particleCount: 150, spread: 70, origin: { y: 0.6 } });
        fetchSubmissions();
        setView('list');
    };

    const handleReject = async (e) => {
        e.preventDefault();
        const form = e.target.closest('form');
        if (!form.notes.value) {
            alert('Please provide feedback on why it needs revision.');
            return;
        }
        await api.post(`/parent/submissions/${selectedSubmission.id}/reject`, {
            parent_notes: form.notes.value
        });
        fetchSubmissions();
        setView('list');
    };

    return (
        <div className="animate-fade-in">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                <h2>{user.role === 'parent' ? 'Evaluation Manager' : 'Academic Challenges'}</h2>
                {user.role === 'parent' && view === 'list' && (
                    <button onClick={() => setView('create')}>+ Create New Eval</button>
                )}
            </div>

            {view === 'list' && (
                <div className="grid">
                    {user.role === 'parent' && submissions.length > 0 && (
                        <div className="card" style={{ gridColumn: '1 / -1', borderColor: 'var(--secondary)', background: 'rgba(236, 72, 153, 0.05)' }}>
                            <h3 style={{ color: 'var(--secondary)', marginBottom: '1rem' }}>Pending Reviews ({submissions.length})</h3>
                            <div className="grid">
                                {submissions.map(s => (
                                    <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem', background: 'var(--surface)', borderRadius: '0.5rem', marginBottom: '0.5rem' }}>
                                        <div>
                                            <strong>{s.child_name}</strong> - {s.evaluation_title}
                                            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Auto-Score: {s.score} | Time: {Math.floor(s.time_spent_seconds/60)}m</div>
                                        </div>
                                        <button onClick={() => openReview(s)} style={{ padding: '0.5rem 1rem', minHeight: 'auto' }}>Review & Mark</button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {evaluations.map(e => (
                        <div key={e.id} className="card">
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
                                <span className="badge" style={{ background: 'var(--purple)', color: 'white' }}>TIMED EVAL</span>
                                <span style={{ fontWeight: 'bold', color: 'var(--primary)' }}>{e.reward_coins}₵</span>
                            </div>
                            <h3>{e.title}</h3>
                            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{e.duration_minutes}m limit • Ages {e.min_age}-{e.max_age}</p>
                            
                            <div style={{ marginTop: '1.5rem' }}>
                                {user.role === 'child' ? (
                                    e.submission ? (
                                        <div style={{ textAlign: 'center' }}>
                                            <div style={{ 
                                                padding: '0.5rem', 
                                                background: e.submission.status === 'approved' ? '#f0fdf4' : e.submission.status === 'rejected' ? '#fef2f2' : '#fff7ed', 
                                                color: e.submission.status === 'approved' ? '#16a34a' : e.submission.status === 'rejected' ? '#ef4444' : '#c2410c', 
                                                borderRadius: '0.5rem', 
                                                fontWeight: 'bold',
                                                marginBottom: '0.5rem'
                                            }}>
                                                {e.submission.status === 'approved' ? `✅ PASSED (${e.submission.score}%)` : e.submission.status === 'rejected' ? '❌ NEEDS WORK' : '⏳ PENDING REVIEW'}
                                            </div>
                                            {(e.submission.status === 'approved' || e.submission.status === 'rejected') && (
                                                <button onClick={() => openResult(e.submission)} className="secondary" style={{ width: '100%', minHeight: 'auto', fontSize: '0.8rem', marginBottom: '0.5rem' }}>View Feedback</button>
                                            )}
                                            {e.submission.status === 'rejected' && (
                                                <button onClick={() => startEvaluation(e.id)} style={{ width: '100%', minHeight: 'auto', fontSize: '0.8rem' }}>Try Again</button>
                                            )}
                                        </div>
                                    ) : (
                                        <button onClick={() => startEvaluation(e.id)} style={{ width: '100%' }}>Start Evaluation</button>
                                    )
                                ) : (
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{new Date(e.created_at).toLocaleDateString()}</div>
                                        <button onClick={() => handleDeleteEval(e.id)} className="secondary" style={{ color: 'var(--secondary)', borderColor: 'var(--secondary)', minHeight: 'auto', padding: '0.3rem 0.6rem', fontSize: '0.75rem' }}>Delete</button>
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {view === 'create' && (
                <div className="card animate-fade-in" style={{ maxWidth: '600px', margin: '0 auto' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                        <h3>New Timed Evaluation</h3>
                        <button className="secondary" onClick={() => setView('list')} style={{ minHeight: 'auto', padding: '0.5rem' }}>✕</button>
                    </div>
                    
                    <form onSubmit={handleCreateEval}>
                        <div className="card" style={{ marginBottom: '1.5rem', background: 'var(--surface-variant)' }}>
                            <label>Evaluation Title</label>
                            <input name="title" placeholder="(e.g. Unit 1 Math Quiz)" required />
                            
                            <label style={{ marginTop: '1rem' }}>Instructions for Student</label>
                            <textarea name="description" placeholder="Optional instructions..." style={{ width: '100%', padding: '0.7rem', borderRadius: '0.5rem', border: '1px solid var(--border)', marginBottom: '1rem' }} />
                            
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                                <div>
                                    <label style={{ fontSize: '0.8rem' }}>Duration (Min)</label>
                                    <input name="duration" type="number" defaultValue="30" required />
                                </div>
                                <div>
                                    <label style={{ fontSize: '0.8rem' }}>Reward (Coins)</label>
                                    <input name="reward" type="number" defaultValue="50" required />
                                </div>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                <div>
                                    <label style={{ fontSize: '0.8rem' }}>Min Age</label>
                                    <input name="min_age" type="number" defaultValue="0" required />
                                </div>
                                <div>
                                    <label style={{ fontSize: '0.8rem' }}>Max Age</label>
                                    <input name="max_age" type="number" defaultValue="18" required />
                                </div>
                            </div>
                        </div>

                        {newEvalQuestions.map((q, idx) => (
                            <div key={idx} style={{ border: '1px solid var(--border)', padding: '1.5rem', borderRadius: '1rem', marginBottom: '1.5rem', position: 'relative', background: 'var(--surface)' }}>
                                <div style={{ position: 'absolute', top: '1rem', right: '1rem', background: 'var(--primary-light)', borderRadius: '50%', width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.7rem', fontWeight: 'bold' }}>
                                    {idx + 1}
                                </div>
                                <h4 style={{ marginBottom: '1rem' }}>Question Details</h4>
                                <input 
                                    placeholder="Enter Question" 
                                    value={q.question_text}
                                    onChange={(e) => updateQuestion(idx, 'question_text', e.target.value)}
                                    required 
                                    style={{ marginBottom: '1rem' }}
                                />
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '1rem' }}>
                                    {q.options.map((opt, oIdx) => (
                                        <input 
                                            key={oIdx} 
                                            placeholder={`Option ${String.fromCharCode(65 + oIdx)}`} 
                                            value={opt}
                                            onChange={(e) => updateQuestion(idx, 'options', e.target.value, oIdx)}
                                            required 
                                        />
                                    ))}
                                </div>
                                <label style={{ fontSize: '0.8rem', display: 'block', marginBottom: '0.25rem' }}>Correct Answer (Select from options below)</label>
                                <select 
                                    value={q.correct_answer}
                                    onChange={(e) => updateQuestion(idx, 'correct_answer', e.target.value)}
                                    required
                                    style={{ width: '100%', padding: '0.75rem', borderRadius: '0.5rem', background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }}
                                >
                                    <option value="">Select Correct Answer</option>
                                    {q.options.filter(o => o.trim() !== '').map(opt => (
                                        <option key={opt} value={opt}>{opt}</option>
                                    ))}
                                </select>
                            </div>
                        ))}

                        <button type="button" onClick={addQuestionField} className="secondary" style={{ width: '100%', borderStyle: 'dashed', marginBottom: '2rem' }}>
                            + Add Question
                        </button>

                        <div style={{ display: 'flex', gap: '1rem', position: 'sticky', bottom: '1rem' }}>
                            <button type="submit" style={{ flex: 1, boxShadow: 'var(--shadow-lg)' }}>Publish Evaluation</button>
                            <button type="button" className="secondary" onClick={() => setView('list')} style={{ flex: 1 }}>Cancel</button>
                        </div>
                    </form>
                </div>
            )}
            {view === 'take' && (
                <div className="card animate-fade-in" style={{ maxWidth: '600px', margin: '0 auto' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                        <h3>{selectedEval.title}</h3>
                        <div style={{ 
                            fontSize: '1.2rem', 
                            fontWeight: 'bold', 
                            color: timeLeft < 60 ? 'var(--secondary)' : 'var(--primary)',
                            padding: '0.5rem 1rem',
                            background: 'var(--background)',
                            borderRadius: '0.5rem'
                        }}>
                            ⏱️ {Math.floor(timeLeft / 60)}:{(timeLeft % 60).toString().padStart(2, '0')}
                        </div>
                    </div>

                    {currentQuestions.map((q, idx) => (
                        <div key={q.id} style={{ marginBottom: '2rem' }}>
                            <p style={{ fontWeight: 'bold', fontSize: '1.1rem', marginBottom: '1rem' }}>{idx + 1}. {q.question_text}</p>
                            <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
                                {q.options.map(opt => (
                                    <button 
                                        key={opt} 
                                        className={answers[q.id] === opt ? '' : 'secondary'}
                                        onClick={() => setAnswers({...answers, [q.id]: opt})}
                                        style={{ justifyContent: 'flex-start', padding: '1rem' }}
                                    >
                                        {opt}
                                    </button>
                                ))}
                            </div>
                        </div>
                    ))}

                    <button onClick={submitEvaluation} className="premium-btn" style={{ width: '100%', background: 'var(--green)', color: 'white' }}>
                        Submit Finish Evaluation
                    </button>
                </div>
            )}

            {view === 'review' && selectedSubmission && (
                <div className="card animate-fade-in" style={{ maxWidth: '700px', margin: '0 auto' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                        <h3>Marking: {selectedSubmission.child_name}'s Work</h3>
                        <button className="secondary" onClick={() => setView('list')} style={{ minHeight: 'auto', padding: '0.5rem' }}>✕ Back</button>
                    </div>

                    <div style={{ marginBottom: '2rem' }}>
                        {reviewQuestions.map((q, idx) => {
                            const childAnswer = JSON.parse(selectedSubmission.answers)[q.id];
                            const isCorrect = childAnswer === q.correct_answer;
                            return (
                                <div key={q.id} style={{ padding: '1.5rem', background: 'var(--background)', borderRadius: '1rem', marginBottom: '1.5rem', border: `2px solid ${isCorrect ? '#16a34a' : '#ef4444'}` }}>
                                    <p style={{ fontWeight: 'bold', marginBottom: '1rem' }}>{idx + 1}. {q.question_text}</p>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                                        {q.options.map(opt => (
                                            <div key={opt} style={{ 
                                                padding: '0.75rem', 
                                                borderRadius: '0.5rem', 
                                                fontSize: '0.9rem',
                                                background: opt === q.correct_answer ? 'rgba(22, 163, 74, 0.2)' : 
                                                           opt === childAnswer ? 'rgba(239, 68, 68, 0.2)' : 'var(--surface)',
                                                border: opt === childAnswer ? '1px solid var(--text)' : '1px solid var(--border)',
                                                color: opt === q.correct_answer ? '#065f46' : 'var(--text)'
                                            }}>
                                                {opt} {opt === q.correct_answer && '✓'} {opt === childAnswer && opt !== q.correct_answer && '✗'}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <form onSubmit={handleApprove} className="card" style={{ background: 'var(--surface-variant)' }}>
                        <h4>Final Grade & Feedback</h4>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', margin: '1rem 0' }}>
                            <div>
                                <label style={{ fontSize: '0.8rem' }}>Manual Score (%)</label>
                                <input name="score" type="number" defaultValue={Math.round((selectedSubmission.score / reviewQuestions.length) * 100)} required />
                            </div>
                            <div>
                                <label style={{ fontSize: '0.8rem' }}>Reward Coins</label>
                                <input value={selectedSubmission.reward_coins} disabled style={{ opacity: 0.7 }} />
                            </div>
                        </div>
                        <label style={{ fontSize: '0.8rem' }}>Feedback for {selectedSubmission.child_name}</label>
                        <textarea name="notes" placeholder="Great effort! Here is what you can improve..." style={{ width: '100%', padding: '0.7rem', borderRadius: '0.5rem', border: '1px solid var(--border)', minHeight: '100px' }} />
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginTop: '1.5rem' }}>
                            <button type="button" onClick={handleReject} className="secondary" style={{ borderColor: 'var(--error, #ef4444)', color: 'var(--error, #ef4444)' }}>Return for Revision</button>
                            <button type="submit">Approve & Award {selectedSubmission.reward_coins}₵</button>
                        </div>
                    </form>
                </div>
            )}
            {view === 'result' && selectedResult && (
                <div className="card animate-fade-in" style={{ maxWidth: '700px', margin: '0 auto' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                        <h3>Academic Result</h3>
                        <button className="secondary" onClick={() => setView('list')} style={{ minHeight: 'auto', padding: '0.5rem' }}>✕ Close</button>
                    </div>

                    <div className="card" style={{ background: 'var(--primary)', color: 'white', textAlign: 'center', marginBottom: '2rem' }}>
                        <div style={{ fontSize: '3rem', marginBottom: '0.5rem' }}>🎓</div>
                        <h2 style={{ color: 'white' }}>Final Score: {selectedResult.score}%</h2>
                        <p style={{ opacity: 0.9 }}>Great effort! Review your parent's feedback below.</p>
                    </div>

                    {selectedResult.parent_notes && (
                        <div className="card" style={{ background: '#f0f9ff', borderColor: '#0ea5e9', marginBottom: '2rem' }}>
                            <h4 style={{ color: '#0369a1', marginBottom: '0.5rem' }}>📝 Parent's Feedback</h4>
                            <p style={{ fontStyle: 'italic', color: '#0c4a6e' }}>"{selectedResult.parent_notes}"</p>
                        </div>
                    )}

                    <div style={{ marginBottom: '2rem' }}>
                        <h4 style={{ marginBottom: '1rem' }}>Review Questions</h4>
                        {resultQuestions.map((q, idx) => {
                            const childAnswer = JSON.parse(selectedResult.answers)[q.id];
                            const isCorrect = childAnswer === q.correct_answer;
                            return (
                                <div key={q.id} style={{ padding: '1rem', background: 'var(--background)', borderRadius: '0.75rem', marginBottom: '1rem', borderLeft: `4px solid ${isCorrect ? '#16a34a' : '#ef4444'}` }}>
                                    <p style={{ fontWeight: 'bold', fontSize: '0.9rem', marginBottom: '0.5rem' }}>{idx + 1}. {q.question_text}</p>
                                    <div style={{ fontSize: '0.8rem' }}>
                                        <div style={{ color: isCorrect ? '#16a34a' : '#ef4444', fontWeight: 'bold' }}>
                                            Your Answer: {childAnswer || 'Not answered'} {isCorrect ? '✓' : '✗'}
                                        </div>
                                        {!isCorrect && (
                                            <div style={{ color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                                                Correct: {q.correct_answer}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
};

export default EvaluationSystem;
