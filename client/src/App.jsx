import React, { useState, useEffect } from 'react';
import { api } from './api';
import ParentDashboard from './components/ParentDashboard';
import ChildDashboard from './components/ChildDashboard';
import LearningDashboard from './components/LearningDashboard';
import EvaluationSystem from './components/EvaluationSystem';
import './index.css';

const SettingsView = ({ theme, setTheme, darkMode, setDarkMode, handleLogout }) => (
    <div className="animate-fade-in" style={{ padding: '1rem 0' }}>
      <h2 style={{ marginBottom: '2rem', textAlign: 'center' }}>App Settings</h2>
      
      <div className="card settings-section">
        <h4>Interface Theme</h4>
        <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap', justifyContent: 'center', padding: '10px 0' }}>
          {['blue', 'red', 'yellow', 'green', 'purple'].map(t => (
            <div 
              key={t} 
              className={`theme-dot ${theme === t ? 'active' : ''}`} 
              style={{ backgroundColor: `var(--${t})` }}
              onClick={() => setTheme(t)}
              title={`${t} theme`}
            />
          ))}
        </div>
      </div>

      <div className="card settings-section">
        <h4>Display Mode</h4>
        <button 
          onClick={() => setDarkMode(!darkMode)} 
          className="secondary"
          style={{ width: '100%', padding: '1rem' }}
        >
          {darkMode ? '☀️ Switch to Light Mode' : '🌙 Switch to Dark Mode'}
        </button>
      </div>

      <div className="logout-container">
        <button onClick={handleLogout} className="logout-btn-premium">
          Logout Profile
        </button>
      </div>
    </div>
);

function App() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState('login'); // login, signup, parent, child
  const [error, setError] = useState('');
  const [theme, setTheme] = useState(localStorage.getItem('theme') || 'blue');
  const [darkMode, setDarkMode] = useState(localStorage.getItem('darkMode') === 'true');
  
  // Child login flow states
  const [familyCode, setFamilyCode] = useState('');
  const [familyChildren, setFamilyChildren] = useState([]);
  const [selectedChildId, setSelectedChildId] = useState(null);
  const [loginStep, setLoginStep] = useState(1); // 1: Family Code, 2: Select Profile, 3: PIN

  const [activeTab, setActiveTab] = useState('overview'); // overview, rewards, performance, settings

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);

    // Refresh child profile if logged in to get latest age/coins from parent updates
    if (user && user.role === 'child') {
      const refreshChildProfile = async () => {
        try {
          const freshChild = await api.get('/child/profile');
          const updatedUser = { ...user, ...freshChild, role: 'child' };
          setUser(updatedUser);
          localStorage.setItem('user', JSON.stringify(updatedUser));
        } catch (err) {
          console.error('Initial profile refresh failed', err);
        }
      };
      refreshChildProfile();
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-dark-mode', darkMode);
    localStorage.setItem('darkMode', darkMode);
  }, [darkMode]);

  useEffect(() => {
    const savedUser = localStorage.getItem('user');
    const token = localStorage.getItem('token');
    if (savedUser && token) {
      const parsedUser = JSON.parse(savedUser);
      setUser(parsedUser);
      setView(parsedUser.role === 'parent' ? 'parent' : 'child');
    }
  }, []);

  useEffect(() => {
    const fetchParentProfile = async () => {
      if (user && user.role === 'parent' && !user.family_code) {
        try {
          const profile = await api.get('/parent/profile');
          const updatedUser = { ...user, ...profile };
          setUser(updatedUser);
          localStorage.setItem('user', JSON.stringify(updatedUser));
        } catch (err) { console.error('Failed to fetch profile', err); }
      }
    };
    fetchParentProfile();
  }, [user]);

  useEffect(() => {
    const handleOnline = () => {
      if (user) {
        console.log('App is online, triggering sync...');
        import('./services/syncService').then(({ syncService }) => {
          syncService.performSync(user);
        });
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [user]);

  const handleLogin = async (e, role) => {
    e.preventDefault();
    setError('');
    const form = e.target;
    
    try {
      if (role === 'parent') {
        const data = { email: form.email.value, password: form.password.value };
        const res = await api.post('/parent/login', data);
        localStorage.setItem('token', res.token);
        localStorage.setItem('user', JSON.stringify(res.user));
        setUser(res.user);
        setView('parent');
      } else {
        const res = await api.post('/child/login', { childId: selectedChildId, pin: form.pin.value });
        localStorage.setItem('token', res.token);
        // FIX 5: fetch fresh profile so age is always DB-current (not from JWT)
        let childData = res.child;
        try {
          const freshProfile = await api.get('/child/profile');
          childData = { ...res.child, ...freshProfile, role: 'child' };
        } catch (e) { /* non-critical, use login response */ }
        localStorage.setItem('user', JSON.stringify(childData));
        setUser(childData);
        setView('child');
      }
    } catch (err) {
      setError(role === 'parent' ? 'Invalid credentials' : 'Invalid PIN');
    }
  };

  const handleFindFamily = async (e) => {
    e.preventDefault();
    setError('');
    const code = e.target.code.value.toUpperCase();
    try {
      const children = await api.get(`/family/${code}`);
      setFamilyChildren(children);
      setFamilyCode(code);
      setLoginStep(2);
    } catch (err) {
      setError('Family not found');
    }
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    setError('');
    const form = e.target;
    try {
      await api.post('/parent/signup', { 
        email: form.email.value, 
        password: form.password.value,
        family_name: form.familyName.value
      });
      setView('login');
      alert('Account created! Please login.');
    } catch (err) {
      setError('Signup failed');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    setView('login');
    setActiveTab('overview');
  };

  return (
    <div className="container animate-fade-in">

      <header>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <h1 style={{ fontSize: '1.25rem', marginBottom: 0 }}>Learn-to-earn</h1>
          </div>

        {user && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            {user.role === 'parent' && (
              <div style={{ textAlign: 'right', paddingRight: '1rem' }}>
                <div style={{ fontWeight: '800', color: 'var(--primary)', fontSize: '0.9rem' }}>{user.family_name}</div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                  Code: <span style={{ fontWeight: '900', color: 'var(--text)' }}>{user.family_code || '...'}</span>
                </div>
              </div>
            )}
          </div>
        )}
      </header>

      <main>
        {!user ? (
          <div style={{ maxWidth: '400px', margin: '5vh auto' }}>
            <div className="card">
              <h2 style={{ textAlign: 'center' }}>{view === 'signup' ? 'Parent Signup' : 'Welcome'}</h2>
              
              {view === 'login' && (
                <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem' }}>
                  <button style={{ flex: 1 }} onClick={() => setView('login-parent')}>Parent</button>
                  <button style={{ flex: 1 }} className="secondary" onClick={() => setView('login-child')}>Child</button>
                </div>
              )}

              {view === 'login-parent' && (
                <form onSubmit={(e) => handleLogin(e, 'parent')}>
                  <input name="email" type="email" placeholder="Email" required />
                  <input name="password" type="password" placeholder="Password" required />
                  <button type="submit" style={{ width: '100%' }}>Login as Parent</button>
                  <p style={{ marginTop: '1rem', textAlign: 'center' }}>
                    No account? <a href="#" onClick={() => setView('signup')} style={{ color: 'var(--primary)' }}>Sign up</a>
                  </p>
                  <button type="button" onClick={() => setView('login')} style={{ marginTop: '1rem', width: '100%', background: 'none', border: '1px solid var(--border)' }}>Back</button>
                </form>
              )}

              {view === 'login-child' && (
                <div>
                  {loginStep === 1 && (
                    <form onSubmit={handleFindFamily}>
                      <h3 style={{ marginBottom: '1rem', textAlign: 'center' }}>Enter Family Code</h3>
                      <input name="code" placeholder="8-character code" required style={{ textAlign: 'center', fontSize: '1.2rem', textTransform: 'uppercase' }} />
                      <button type="submit" style={{ width: '100%' }}>Find Family</button>
                    </form>
                  )}

                  {loginStep === 2 && (
                    <div>
                      <h3 style={{ marginBottom: '1rem', textAlign: 'center' }}>Who are you?</h3>
                      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '1.5rem' }}>
                        {familyChildren.map(c => (
                          <button key={c.id} className="secondary" onClick={() => { setSelectedChildId(c.id); setLoginStep(3); }}>
                            {c.name}
                          </button>
                        ))}
                      </div>
                      <button type="button" onClick={() => setLoginStep(1)} style={{ width: '100%', background: 'none', border: '1px solid var(--border)' }}>Back</button>
                    </div>
                  )}

                  {loginStep === 3 && (
                    <form onSubmit={(e) => handleLogin(e, 'child')}>
                      <h3 style={{ marginBottom: '1rem', textAlign: 'center' }}>Enter your PIN</h3>
                      <input name="pin" type="password" placeholder="PIN" required style={{ textAlign: 'center', fontSize: '1.2rem' }} />
                      <button type="submit" className="secondary" style={{ width: '100%' }}>Login</button>
                      <button type="button" onClick={() => setLoginStep(2)} style={{ marginTop: '1rem', width: '100%', background: 'none', border: '1px solid var(--border)' }}>Back</button>
                    </form>
                  )}
                  
                  <button type="button" onClick={() => { setView('login'); setLoginStep(1); }} style={{ marginTop: '1.5rem', width: '100%', background: 'none', color: 'var(--text-muted)' }}>Cancel</button>
                </div>
              )}

              {view === 'signup' && (
                <form onSubmit={handleSignup}>
                  <input name="familyName" placeholder="Family Name (e.g., Smith Family)" required />
                  <input name="email" type="email" placeholder="Email" required />
                  <input name="password" type="password" placeholder="Password" required />
                  <button type="submit" style={{ width: '100%' }}>Create Parent Account</button>
                  <p style={{ marginTop: '1rem', textAlign: 'center' }}>
                    Already have an account? <a href="#" onClick={() => setView('login')} style={{ color: 'var(--primary)' }}>Login</a>
                  </p>
                </form>
              )}

              {error && <p style={{ color: 'var(--secondary)', marginTop: '1rem' }}>{error}</p>}
            </div>
          </div>
        ) : (user.role === 'parent' && activeTab === 'settings') ? (
          <SettingsView 
            theme={theme} 
            setTheme={setTheme} 
            darkMode={darkMode} 
            setDarkMode={setDarkMode} 
            handleLogout={handleLogout} 
          />
        ) : activeTab === 'learning' ? (
          <LearningDashboard user={user} />
        ) : user.role === 'parent' ? (
          <ParentDashboard user={user} activeTab={activeTab} setActiveTab={setActiveTab} />
        ) : (
          <ChildDashboard user={user} setUser={setUser} activeTab={activeTab} setActiveTab={setActiveTab} handleLogout={handleLogout} />
        )}
      </main>

      {user && (
        <nav className="bottom-nav">
          <div className={`nav-item ${activeTab === 'overview' ? 'active' : ''}`} onClick={() => setActiveTab('overview')}>
            <span className="nav-icon">🏠</span>
            <span>Home</span>
          </div>
          <div className={`nav-item ${activeTab === 'learning' ? 'active' : ''}`} onClick={() => setActiveTab('learning')}>
            <span className="nav-icon">📚</span>
            <span>Learning</span>
          </div>
          {user.role === 'parent' ? (
            <>
              <div className={`nav-item ${activeTab === 'rewards' ? 'active' : ''}`} onClick={() => setActiveTab('rewards')}>
                <span className="nav-icon">🎁</span>
                <span>Rewards</span>
              </div>
              <div className={`nav-item ${activeTab === 'performance' ? 'active' : ''}`} onClick={() => setActiveTab('performance')}>
                <span className="nav-icon">📈</span>
                <span>Performance</span>
              </div>
              <div className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`} onClick={() => setActiveTab('settings')}>
                <span className="nav-icon">⚙️</span>
                <span>Settings</span>
              </div>
            </>
          ) : (
            <>
              <div className={`nav-item ${activeTab === 'rewards' ? 'active' : ''}`} onClick={() => setActiveTab('rewards')}>
                <span className="nav-icon">🎁</span>
                <span>Rewards</span>
              </div>
              <div className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`} onClick={() => setActiveTab('settings')}>
                <span className="nav-icon">⚙️</span>
                <span>Settings</span>
              </div>
            </>
          )}
        </nav>
      )}
    </div>
  );
}

export default App;
