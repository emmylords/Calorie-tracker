/* ====================================================================
   CaloriQ — Smart Calorie Tracker
   Pure Vanilla JS — No framework, no backend, localStorage only
   ==================================================================== */

(function () {
    'use strict';

    // ── Utility helpers ──────────────────────────────────────────────
    const $ = (sel) => document.querySelector(sel);
    const $$ = (sel) => document.querySelectorAll(sel);

    function generateId() {
        return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    }

    function getDateKey(date) {
        const d = date || new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function formatDateDisplay(date) {
        const options = { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' };
        return date.toLocaleDateString('en-US', options);
    }

    function clamp(val, min, max) {
        return Math.min(Math.max(val, min), max);
    }

    // ── State ────────────────────────────────────────────────────────
    const STORAGE_KEY = 'caloriq_data';

    const defaultGoals = {
        calories: 2000,
        protein: 150,
        carbs: 250,
        fat: 65,
    };

    let state = {
        currentDate: new Date(),
        goals: { ...defaultGoals },
        meals: {}, // { 'YYYY-MM-DD': [ { id, name, category, calories, protein, carbs, fat, serving, time } ] }
    };

    // ── LocalStorage ─────────────────────────────────────────────────
    function loadState() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                state.goals = parsed.goals || { ...defaultGoals };
                state.meals = parsed.meals || {};
            }
        } catch (e) {
            console.warn('Failed to load state from localStorage', e);
        }
    }

    function saveState() {
        try {
            const toSave = {
                goals: state.goals,
                meals: state.meals,
            };
            localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
        } catch (e) {
            console.warn('Failed to save state to localStorage', e);
        }
    }

    // ── Ring SVG gradient (needs to be added dynamically) ────────────
    function injectRingGradient() {
        const svg = $('#calorie-ring');
        const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
        const grad = document.createElementNS('http://www.w3.org/2000/svg', 'linearGradient');
        grad.setAttribute('id', 'ringGradient');
        grad.setAttribute('x1', '0%');
        grad.setAttribute('y1', '0%');
        grad.setAttribute('x2', '100%');
        grad.setAttribute('y2', '100%');

        const stop1 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
        stop1.setAttribute('offset', '0%');
        stop1.setAttribute('stop-color', '#6366f1');

        const stop2 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
        stop2.setAttribute('offset', '50%');
        stop2.setAttribute('stop-color', '#a855f7');

        const stop3 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
        stop3.setAttribute('offset', '100%');
        stop3.setAttribute('stop-color', '#ec4899');

        grad.appendChild(stop1);
        grad.appendChild(stop2);
        grad.appendChild(stop3);
        defs.appendChild(grad);
        svg.insertBefore(defs, svg.firstChild);
    }

    // ── Rendering ────────────────────────────────────────────────────
    function getMealsForDate(dateKey) {
        return state.meals[dateKey] || [];
    }

    function calcTotals(meals) {
        return meals.reduce(
            (acc, m) => {
                acc.calories += m.calories || 0;
                acc.protein += m.protein || 0;
                acc.carbs += m.carbs || 0;
                acc.fat += m.fat || 0;
                return acc;
            },
            { calories: 0, protein: 0, carbs: 0, fat: 0 }
        );
    }

    function updateHeaderDate() {
        const today = new Date();
        const isToday = getDateKey(state.currentDate) === getDateKey(today);
        const dateStr = isToday ? 'Today — ' + formatDateDisplay(state.currentDate) : formatDateDisplay(state.currentDate);
        $('#header-date').textContent = dateStr;
    }

    function updateCalorieRing(totals) {
        const goal = state.goals.calories || 2000;
        const consumed = totals.calories;
        const remaining = Math.max(goal - consumed, 0);
        const pct = clamp(consumed / goal, 0, 1);
        const circumference = 2 * Math.PI * 70; // r=70

        $('#ring-consumed').textContent = consumed.toLocaleString();
        $('#ring-goal').textContent = goal.toLocaleString();
        $('#stat-remaining').textContent = remaining.toLocaleString();
        $('#stat-consumed').textContent = consumed.toLocaleString();

        const offset = circumference - pct * circumference;
        $('#ring-progress').style.strokeDashoffset = offset;

        // Color feedback — over budget = red glow
        const ring = $('#ring-progress');
        if (consumed > goal) {
            ring.style.filter = 'drop-shadow(0 0 10px rgba(239,68,68,0.5))';
            $('#stat-remaining').style.color = '#ef4444';
            $('#stat-remaining').textContent = '+' + (consumed - goal).toLocaleString();
        } else {
            ring.style.filter = 'drop-shadow(0 0 8px rgba(99,102,241,0.4))';
            $('#stat-remaining').style.color = '';
        }
    }

    function updateMacros(totals) {
        const goals = state.goals;

        $('#macro-protein').textContent = totals.protein + 'g';
        $('#macro-carbs').textContent = totals.carbs + 'g';
        $('#macro-fat').textContent = totals.fat + 'g';

        const pProtein = clamp((totals.protein / (goals.protein || 150)) * 100, 0, 100);
        const pCarbs = clamp((totals.carbs / (goals.carbs || 250)) * 100, 0, 100);
        const pFat = clamp((totals.fat / (goals.fat || 65)) * 100, 0, 100);

        $('#bar-protein').style.width = pProtein + '%';
        $('#bar-carbs').style.width = pCarbs + '%';
        $('#bar-fat').style.width = pFat + '%';
    }

    function updateMealCategories(meals) {
        const categories = ['breakfast', 'lunch', 'dinner', 'snacks'];

        categories.forEach((cat) => {
            const items = meals.filter((m) => m.category === cat);
            const container = $(`#items-${cat}`);
            const calLabel = $(`#cal-${cat}`);

            const catCals = items.reduce((sum, m) => sum + (m.calories || 0), 0);
            calLabel.textContent = catCals.toLocaleString() + ' kcal';

            container.innerHTML = '';

            if (items.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'empty-state';
                empty.textContent = 'No items logged';
                container.appendChild(empty);
                return;
            }

            items.forEach((item, idx) => {
                const el = document.createElement('div');
                el.className = 'meal-item';
                el.style.animationDelay = `${idx * 0.05}s`;

                const metaParts = [];
                if (item.serving) metaParts.push(item.serving);
                if (item.protein) metaParts.push(`P: ${item.protein}g`);
                if (item.carbs) metaParts.push(`C: ${item.carbs}g`);
                if (item.fat) metaParts.push(`F: ${item.fat}g`);

                el.innerHTML = `
                    <div class="meal-item-left">
                        <span class="meal-item-name">${escapeHtml(item.name)}</span>
                        <span class="meal-item-meta">${metaParts.join(' · ')}</span>
                    </div>
                    <div class="meal-item-right">
                        <span class="meal-item-kcal">${item.calories} kcal</span>
                        <button class="btn-delete-meal" data-id="${item.id}" aria-label="Delete ${escapeHtml(item.name)}">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <polyline points="3 6 5 6 21 6"/>
                                <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
                            </svg>
                        </button>
                    </div>
                `;

                container.appendChild(el);
            });
        });
    }

    function updateWeeklyChart() {
        const container = $('#weekly-chart');
        container.innerHTML = '';

        const today = new Date();
        const todayKey = getDateKey(today);
        const goal = state.goals.calories || 2000;
        const days = [];

        // Gather last 7 days
        for (let i = 6; i >= 0; i--) {
            const d = new Date(today);
            d.setDate(d.getDate() - i);
            const key = getDateKey(d);
            const meals = getMealsForDate(key);
            const totals = calcTotals(meals);
            days.push({
                key,
                label: d.toLocaleDateString('en-US', { weekday: 'short' }),
                calories: totals.calories,
                isToday: key === todayKey,
            });
        }

        const maxCal = Math.max(goal, ...days.map((d) => d.calories), 1);

        days.forEach((day) => {
            const wrapper = document.createElement('div');
            wrapper.className = 'chart-bar-wrapper';

            const value = document.createElement('span');
            value.className = 'chart-bar-value';
            value.textContent = day.calories > 0 ? day.calories : '';

            const track = document.createElement('div');
            track.className = 'chart-bar-track';

            const bar = document.createElement('div');
            bar.className = 'chart-bar' + (day.isToday ? ' today' : '');
            const heightPct = (day.calories / maxCal) * 100;
            bar.style.height = '0%';

            // Animate bars on next frame
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    bar.style.height = heightPct + '%';
                });
            });

            track.appendChild(bar);

            const label = document.createElement('span');
            label.className = 'chart-bar-label' + (day.isToday ? ' active' : '');
            label.textContent = day.label;

            wrapper.appendChild(value);
            wrapper.appendChild(track);
            wrapper.appendChild(label);
            container.appendChild(wrapper);
        });
    }

    function updateGoalInputs() {
        $('#goal-calories').value = state.goals.calories;
        $('#goal-protein').value = state.goals.protein;
        $('#goal-carbs').value = state.goals.carbs;
        $('#goal-fat').value = state.goals.fat;
    }

    function renderAll() {
        const dateKey = getDateKey(state.currentDate);
        const meals = getMealsForDate(dateKey);
        const totals = calcTotals(meals);

        updateHeaderDate();
        updateCalorieRing(totals);
        updateMacros(totals);
        updateMealCategories(meals);
        updateWeeklyChart();
        updateGoalInputs();
    }

    // ── XSS Safety ───────────────────────────────────────────────────
    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // ── Toast ────────────────────────────────────────────────────────
    let toastTimeout = null;

    function showToast(msg, isError) {
        const toast = $('#toast');
        toast.textContent = msg;
        toast.className = 'toast show' + (isError ? ' error' : '');

        if (toastTimeout) clearTimeout(toastTimeout);
        toastTimeout = setTimeout(() => {
            toast.className = 'toast';
        }, 2800);
    }

    // ── Event Handlers ───────────────────────────────────────────────

    // Date navigation
    function changeDate(offset) {
        const d = new Date(state.currentDate);
        d.setDate(d.getDate() + offset);
        state.currentDate = d;
        renderAll();
    }

    $('#btn-prev-day').addEventListener('click', () => changeDate(-1));
    $('#btn-next-day').addEventListener('click', () => changeDate(1));
    $('#btn-today').addEventListener('click', () => {
        state.currentDate = new Date();
        renderAll();
    });

    // Modal
    const overlay = $('#modal-overlay');
    const mealForm = $('#meal-form');

    function openModal() {
        overlay.classList.add('active');
        // Auto-select meal category based on time
        const hour = new Date().getHours();
        let defaultCat = 'snacks';
        if (hour >= 5 && hour < 11) defaultCat = 'breakfast';
        else if (hour >= 11 && hour < 15) defaultCat = 'lunch';
        else if (hour >= 15 && hour < 21) defaultCat = 'dinner';
        $('#meal-category-select').value = defaultCat;
        setTimeout(() => $('#meal-name').focus(), 200);
    }

    function closeModal() {
        overlay.classList.remove('active');
        mealForm.reset();
    }

    $('#btn-add-meal').addEventListener('click', openModal);
    $('#btn-close-modal').addEventListener('click', closeModal);
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeModal();
    });

    // Escape key to close
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && overlay.classList.contains('active')) {
            closeModal();
        }
    });

    // Submit meal
    mealForm.addEventListener('submit', (e) => {
        e.preventDefault();

        const name = $('#meal-name').value.trim();
        const category = $('#meal-category-select').value;
        const calories = parseInt($('#meal-calories').value) || 0;
        const protein = parseInt($('#meal-protein').value) || 0;
        const carbs = parseInt($('#meal-carbs').value) || 0;
        const fat = parseInt($('#meal-fat').value) || 0;
        const serving = $('#meal-serving').value.trim();

        if (!name) {
            showToast('Please enter a food name', true);
            return;
        }
        if (calories <= 0) {
            showToast('Please enter calories', true);
            return;
        }

        const dateKey = getDateKey(state.currentDate);
        if (!state.meals[dateKey]) {
            state.meals[dateKey] = [];
        }

        state.meals[dateKey].push({
            id: generateId(),
            name,
            category,
            calories,
            protein,
            carbs,
            fat,
            serving,
            time: new Date().toISOString(),
        });

        saveState();
        closeModal();
        renderAll();
        showToast(`✓ ${name} added — ${calories} kcal`);
    });

    // Delete meal
    document.addEventListener('click', (e) => {
        const btn = e.target.closest('.btn-delete-meal');
        if (!btn) return;

        const id = btn.dataset.id;
        const dateKey = getDateKey(state.currentDate);
        const meals = state.meals[dateKey];
        if (!meals) return;

        const idx = meals.findIndex((m) => m.id === id);
        if (idx === -1) return;

        const removed = meals[idx];
        meals.splice(idx, 1);

        // Clean up empty date keys
        if (meals.length === 0) {
            delete state.meals[dateKey];
        }

        saveState();
        renderAll();
        showToast(`Removed ${removed.name}`);
    });

    // Save goals
    $('#btn-save-goals').addEventListener('click', () => {
        const cal = parseInt($('#goal-calories').value) || 2000;
        const pro = parseInt($('#goal-protein').value) || 150;
        const carb = parseInt($('#goal-carbs').value) || 250;
        const fat = parseInt($('#goal-fat').value) || 65;

        state.goals = {
            calories: clamp(cal, 500, 10000),
            protein: clamp(pro, 0, 500),
            carbs: clamp(carb, 0, 800),
            fat: clamp(fat, 0, 300),
        };

        saveState();
        renderAll();
        showToast('✓ Goals updated');
    });

    // ── Initialize ───────────────────────────────────────────────────
    function init() {
        injectRingGradient();
        loadState();
        renderAll();
    }

    // Run on DOM ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
