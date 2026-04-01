
async function test() {
    const API_BASE = 'http://localhost:5000/api';
    let parentToken, childToken;

    console.log('1. Testing Parent Signup...');
    await fetch(`${API_BASE}/parent/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'test@example.com', password: 'password123' })
    });

    console.log('2. Testing Parent Login...');
    const loginRes = await fetch(`${API_BASE}/parent/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'test@example.com', password: 'password123' })
    });
    const loginData = await loginRes.json();
    parentToken = loginData.token;
    console.log('Parent Token:', parentToken ? 'Success' : 'Failed');

    console.log('3. Testing Add Child...');
    const childRes = await fetch(`${API_BASE}/parent/children`, {
        method: 'POST',
        headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${parentToken}`
        },
        body: JSON.stringify({ name: 'Iven', pin: '1234' })
    });
    const childData = await childRes.json();
    console.log('Child Data:', childData);

    console.log('4. Testing Child Login...');
    const cLoginRes = await fetch(`${API_BASE}/child/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ childId: childData.id, pin: '1234' })
    });
    const cLoginData = await cLoginRes.json();
    childToken = cLoginData.token;
    const childId = cLoginData.child.id;
    console.log('Child Token:', childToken ? 'Success' : 'Failed');

    console.log('5. Testing Assign Task...');
    await fetch(`${API_BASE}/parent/tasks`, {
        method: 'POST',
        headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${parentToken}`
        },
        body: JSON.stringify({ child_id: childId, title: 'Read', description: 'Read 20m', coins: 50 })
    });

    console.log('6. Testing Child Tasks...');
    const tasksRes = await fetch(`${API_BASE}/child/tasks`, {
        headers: { 'Authorization': `Bearer ${childToken}` }
    });
    const tasks = await tasksRes.json();
    console.log('Tasks:', tasks);

    console.log('7. Testing Complete Task...');
    if (tasks.length > 0) {
        await fetch(`${API_BASE}/child/tasks/${tasks[0].id}/complete`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${childToken}` }
        });
        console.log('Task completed');
    }

    console.log('8. Testing Add Reward...');
    await fetch(`${API_BASE}/parent/rewards`, {
        method: 'POST',
        headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${parentToken}`
        },
        body: JSON.stringify({ title: 'TV Time', coin_cost: 10 })
    });

    console.log('9. Testing Create Evaluation...');
    const evalRes = await fetch(`${API_BASE}/evaluations`, {
        method: 'POST',
        headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${parentToken}`
        },
        body: JSON.stringify({ 
            title: 'Math Quiz', 
            description: '1+1=?', 
            duration_minutes: 5, 
            reward_coins: 100,
            questions: [{ question_text: 'What is 1+1?', options: ['1','2','3','4'], correct_answer: '2' }]
        })
    });
    const evalData = await evalRes.json();
    console.log('Eval Created:', evalData);

    console.log('10. Testing Submit Evaluation...');
    await fetch(`${API_BASE}/evaluations/${evalData.id}/submit`, {
        method: 'POST',
        headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${childToken}`
        },
        body: JSON.stringify({ answers: { 1: '2' }, time_spent_seconds: 10, score: 1 })
    });
    console.log('Eval Submitted');

    console.log('API Verification Complete.');
}

test().catch(console.error);
