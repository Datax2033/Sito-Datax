const drawerTrigger = document.getElementById('drawerTrigger');
const drawerOverlay = document.getElementById('drawerOverlay');
const navLinks = document.querySelectorAll('.nav-link');
const themeToggle = document.getElementById('themeToggle');
const themeText = document.getElementById('themeText');
const themeIcon = document.getElementById('themeIcon');
const htmlElement = document.documentElement;

// 1. Apertura e chiusura menu laterale
function toggleDrawer() {
    const isOpen = drawerOverlay.classList.toggle('is-open');
    drawerTrigger.classList.toggle('is-open', isOpen);
    drawerTrigger.setAttribute('aria-expanded', isOpen);
    drawerOverlay.setAttribute('aria-hidden', !isOpen);
    document.body.style.overflow = isOpen ? 'hidden' : '';

    // Richiude il sotto-menu Progetti quando il menu laterale viene chiuso
    if (!isOpen && projectsItem) {
        projectsItem.classList.remove('is-expanded');
        projectsToggle.setAttribute('aria-expanded', 'false');
    }
}


drawerTrigger.addEventListener('click', toggleDrawer);

const pageViews = document.querySelectorAll('.page-view');

// ==========================================================================
// GESTIONE SOTTO-MENU PROGETTI
// ==========================================================================
const projectsToggle = document.getElementById('projectsToggle');
const projectsItem = projectsToggle ? projectsToggle.closest('.has-submenu') : null;

if (projectsToggle && projectsItem) {
    projectsToggle.addEventListener('click', () => {
        const isExpanded = projectsItem.classList.toggle('is-expanded');
        projectsToggle.setAttribute('aria-expanded', isExpanded);
    });
}

function showPage(pageId) {
    // Rimuove # dall'id se presente
    const targetId = pageId.replace('#', '') || 'home';

    pageViews.forEach(view => {
        view.classList.toggle('is-active', view.id === targetId);
    });

    window.scrollTo({ top: 0, behavior: 'smooth' });
}

navLinks.forEach(link => {
    link.addEventListener('click', (e) => {
        e.preventDefault(); // Evita il salto brusco dell'ancora HTML
        const href = link.getAttribute('href');

        showPage(href);
        history.pushState(null, '', href); // Aggiorna l'URL nel browser

        if (drawerOverlay.classList.contains('is-open')) {
            toggleDrawer();
        }
    });
});

// Supporta i tasti Avanti/Indietro del browser e l'apertura diretta con #sezione
window.addEventListener('popstate', () => showPage(window.location.hash));
window.addEventListener('DOMContentLoaded', () => {
    if (window.location.hash) {
        showPage(window.location.hash);
    }
});


document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && drawerOverlay.classList.contains('is-open')) {
    toggleDrawer();
  }
});

// 2. Gestione Tema Chiaro / Scuro
const sunSVG = '<circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>';
const moonSVG = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>';

function applyTheme(theme) {
  htmlElement.setAttribute('data-theme', theme);
  localStorage.setItem('site-theme', theme);
  if (theme === 'dark') {
    themeText.textContent = 'Tema Chiaro';
    themeIcon.innerHTML = sunSVG;
  } else {
    themeText.textContent = 'Tema Scuro';
    themeIcon.innerHTML = moonSVG;
  }
}

const savedTheme = localStorage.getItem('site-theme') || 'dark';
applyTheme(savedTheme);

themeToggle.addEventListener('click', () => {
  const currentTheme = htmlElement.getAttribute('data-theme');
  applyTheme(currentTheme === 'dark' ? 'light' : 'dark');
});

// ==========================================================================
// 3. CONTROLLER ARDUINO R4 WIFI (WEB BLUETOOTH + WEB SERIAL)
// ==========================================================================
const connectArduinoBtn = document.getElementById('connectArduinoBtn');
const connectionMode = document.getElementById('connectionMode');
const arduinoStatusDot = document.getElementById('arduinoStatusDot');
const arduinoStatusTitle = document.getElementById('arduinoStatusTitle');
const arduinoStatusDesc = document.getElementById('arduinoStatusDesc');
const serialConsole = document.getElementById('serialConsole');
const clearLogBtn = document.getElementById('clearLogBtn');
const padButtons = document.querySelectorAll('.pad-btn');

// UUID standard per il servizio UART Bluetooth (compatibile con lo sketch R4 WiFi)
const BLE_SERVICE_UUID = '19b10000-e8f2-537e-4f6c-d104768a1214';
const BLE_CHAR_UUID = '19b10001-e8f2-537e-4f6c-d104768a1214';

let activeMode = null; // 'ble' oppure 'serial'
let bleDevice = null;
let bleCharacteristic = null;
let serialPort = null;
let serialWriter = null;

function writeLog(message, command = '') {
    const line = document.createElement('div');
    line.className = 'log-line';
    const time = new Date().toLocaleTimeString('it-IT', { hour12: false });
    line.innerHTML = `[${time}] ${message} ${command ? `<span class="cmd-tag">${command}</span>` : ''}`;
    serialConsole.appendChild(line);
    serialConsole.scrollTop = serialConsole.scrollHeight;
}

clearLogBtn.addEventListener('click', () => {
    serialConsole.innerHTML = '';
});

function setConnectedUI(title, desc) {
    arduinoStatusDot.classList.add('is-connected');
    arduinoStatusTitle.textContent = title;
    arduinoStatusDesc.textContent = desc;
    connectArduinoBtn.textContent = 'Disconnetti';
    connectionMode.disabled = true;
}

function setDisconnectedUI(desc = 'Scegli la modalità wireless (Bluetooth) o cavo USB.') {
    arduinoStatusDot.classList.remove('is-connected');
    arduinoStatusTitle.textContent = 'Disconnesso';
    arduinoStatusDesc.textContent = desc;
    connectArduinoBtn.textContent = 'Connetti';
    connectionMode.disabled = false;
    activeMode = null;
}

// Gestione pulsante Connetti / Disconnetti
connectArduinoBtn.addEventListener('click', async () => {
    // Se già connesso, esegui disconnessione
    if (activeMode === 'ble' && bleDevice) {
        if (bleDevice.gatt.connected) bleDevice.gatt.disconnect();
        bleDevice = null;
        bleCharacteristic = null;
        setDisconnectedUI('Connessione Bluetooth terminata.');
        writeLog('Disconnesso dal Bluetooth.');
        return;
    }

    if (activeMode === 'serial' && serialPort) {
        try {
            if (serialWriter) {
                serialWriter.releaseLock();
                serialWriter = null;
            }
            await serialPort.close();
        } catch (err) {
            writeLog(`Errore chiusura porta: ${err.message}`);
        }
        serialPort = null;
        setDisconnectedUI('Connessione USB terminata.');
        writeLog('Disconnesso dalla porta USB.');
        return;
    }

    // Avvia nuova connessione in base alla scelta
    const mode = connectionMode.value;

    if (mode === 'ble') {
        if (!('bluetooth' in navigator)) {
            writeLog('Errore: Il tuo browser non supporta Web Bluetooth. Usa Chrome o Edge.');
            return;
        }
        try {
            writeLog('Ricerca Arduino UNO R4 WiFi via Bluetooth...');
            bleDevice = await navigator.bluetooth.requestDevice({
                filters: [{ services: [BLE_SERVICE_UUID] }]
            });

            bleDevice.addEventListener('gattserverdisconnected', () => {
                setDisconnectedUI('Dispositivo Bluetooth scollegato.');
                writeLog('Arduino R4 disconnesso.');
            });

            const server = await bleDevice.gatt.connect();
            const service = await server.getPrimaryService(BLE_SERVICE_UUID);
            bleCharacteristic = await service.getCharacteristic(BLE_CHAR_UUID);

            activeMode = 'ble';
            setConnectedUI('Connesso via Bluetooth', `Dispositivo: ${bleDevice.name || 'Arduino R4 WiFi'}`);
            writeLog('Connesso via Bluetooth a', bleDevice.name || 'Arduino R4 WiFi');
        } catch (err) {
            writeLog(`Connessione Bluetooth annullata: ${err.message}`);
        }
    }
    else if (mode === 'serial') {
        if (!('serial' in navigator)) {
            writeLog('Errore: Il tuo browser non supporta Web Serial. Usa Chrome o Edge.');
            return;
        }
        try {
            serialPort = await navigator.serial.requestPort();
            await serialPort.open({ baudRate: 9600 });
            serialWriter = serialPort.writable.getWriter();

            activeMode = 'serial';
            setConnectedUI('Connesso via Cavo USB', 'Comunicazione seriale attiva a 9600 baud.');
            writeLog('Porta seriale USB aperta con successo.');
        } catch (err) {
            serialPort = null;
            writeLog(`Connessione USB annullata: ${err.message}`);
        }
    }
});

// Invio comando unificato (Bluetooth o Seriale)
async function sendArduinoCommand(cmd) {
    if (activeMode === 'ble' && bleCharacteristic) {
        try {
            const data = new TextEncoder().encode(cmd);
            await bleCharacteristic.writeValue(data);
            writeLog('Inviato (BLE) ->', cmd);
        } catch (err) {
            writeLog(`Errore invio BLE: ${err.message}`);
        }
    }
    else if (activeMode === 'serial' && serialWriter) {
        try {
            const data = new TextEncoder().encode(cmd + '\n');
            await serialWriter.write(data);
            writeLog('Inviato (USB) ->', cmd);
        } catch (err) {
            writeLog(`Errore invio USB: ${err.message}`);
        }
    }
    else {
        writeLog('Simulazione (non connesso) ->', cmd);
    }
}

// Click sui pulsanti a schermo
padButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        const cmd = btn.getAttribute('data-cmd');
        sendArduinoCommand(cmd);
    });
});

// Supporto tastiera quando la pagina Arduino è attiva
const keyMap = {
    'ArrowUp': 'UP', 'ArrowDown': 'DOWN',
    'ArrowLeft': 'LEFT', 'ArrowRight': 'RIGHT',
    'a': 'A', 'A': 'A', 'b': 'B', 'B': 'B'
};

document.addEventListener('keydown', (e) => {
    const arduinoSection = document.getElementById('arduino');
    if (!arduinoSection || !arduinoSection.classList.contains('is-active')) return;

    const cmd = keyMap[e.key];
    if (cmd) {
        e.preventDefault();
        const targetBtn = document.querySelector(`.pad-btn[data-cmd="${cmd}"]`);
        if (targetBtn && !targetBtn.classList.contains('is-pressed')) {
            targetBtn.classList.add('is-pressed');
            sendArduinoCommand(cmd);
        }
    }
});

document.addEventListener('keyup', (e) => {
    const cmd = keyMap[e.key];
    if (cmd) {
        const targetBtn = document.querySelector(`.pad-btn[data-cmd="${cmd}"]`);
        if (targetBtn) targetBtn.classList.remove('is-pressed');
    }
});

// ==========================================================================
// 4. TASK & PROJECT MANAGER COMPLETO (DOM PURO)
// ==========================================================================
(function initTaskManager() {
    const STORAGE_KEY = 'bento_tm_data_v1';
    const DEFAULT_DATA = {
        spaces: [
            {
                id: 'sp-create',
                name: 'Minecraft Create',
                projects: [
                    {
                        id: 'pr-andesite',
                        name: 'Fabbrica di Andesite',
                        lists: [
                            { id: 'ls-estrazione', name: 'Estrazione e Processamento' },
                            { id: 'ls-logistica', name: 'Treni e Logistica' }
                        ]
                    }
                ]
            },
            {
                id: 'sp-dev',
                name: 'Sviluppo Software',
                projects: [
                    {
                        id: 'pr-webapp',
                        name: 'Sito Portfolio e Arduino',
                        lists: [
                            { id: 'ls-frontend', name: 'Frontend e UI' }
                        ]
                    }
                ]
            }
        ],
        tasks: [
            {
                id: 't-1',
                listId: 'ls-estrazione',
                parentId: null,
                title: 'Costruisci 4 Mechanical Press',
                status: 'in_progress',
                priority: 'urgent',
                tags: ['crafting', 'automazione'],
                customFields: [
                    { key: 'Stress Units (SU)', value: '1024' },
                    { key: 'Versione', value: 'Create 0.5.1' }
                ],
                dependsOn: '',
                recurrence: 'none',
                isMilestone: false,
                startDate: '2026-12-10',
                dueDate: '2026-12-14',
                timeSpentSec: 1840,
                checklist: [
                    { text: '4x Andesite Casing', done: true },
                    { text: '4x Block of Iron', done: true },
                    { text: '4x Shaft', done: false }
                ],
                links: ['https://fandom.com'],
                githubRef: '',
                notes: 'Collegare all’albero principale tramite Gearbox.'
            },
            {
                id: 't-2',
                listId: 'ls-logistica',
                parentId: null,
                title: 'Assembla Treno Trasporto Risorse',
                status: 'todo',
                priority: 'high',
                tags: ['treni', 'redstone'],
                customFields: [
                    { key: 'Stress Units (SU)', value: '512' },
                    { key: 'Quantità', value: '3 Vagoni' }
                ],
                dependsOn: 't-1',
                recurrence: 'none',
                isMilestone: true,
                startDate: '2026-12-15',
                dueDate: '2026-12-18',
                timeSpentSec: 0,
                checklist: [
                    { text: 'Train Station', done: false },
                    { text: 'Train Controls', done: false }
                ],
                links: [],
                githubRef: '',
                notes: 'Bloccato finché le presse non producono abbastanza lega.'
            },
            {
                id: 't-3',
                listId: 'ls-frontend',
                parentId: null,
                title: 'Backup settimanale repository GitHub',
                status: 'todo',
                priority: 'medium',
                tags: ['manutenzione', 'git'],
                customFields: [
                    { key: 'Difficoltà', value: 'Bassa' }
                ],
                dependsOn: '',
                recurrence: 'weekly',
                isMilestone: false,
                startDate: '2026-12-11',
                dueDate: '2026-12-13',
                timeSpentSec: 300,
                checklist: [],
                links: [],
                githubRef: 'main@latest',
                notes: 'Esportare anche il JSON del Task Manager.'
            }
        ],
        automations: [
            {
                id: 'auto-1',
                name: 'Tag #fatto al completamento',
                triggerStatus: 'done',
                addTag: 'fatto',
                enabled: true
            }
        ],
        templates: [
            {
                id: 'tpl-farm',
                name: 'Nuova Farm Create',
                tasks: [
                    { title: 'Progetta layout in Creativa', priority: 'high', tags: ['progetto'], checklist: ['Calcola SU totali', 'Salva Schematic'] },
                    { title: 'Raccogli materiali necessari', priority: 'medium', tags: ['risorse'], checklist: ['Andesite Alloy', 'Cogwheel e Shaft', 'Belt'] },
                    { title: 'Costruisci e testa efficienza', priority: 'urgent', tags: ['build'], checklist: ['Verifica colli di bottiglia'] }
                ]
            },
            {
                id: 'tpl-dev',
                name: 'Nuova Feature Software',
                tasks: [
                    { title: 'Analisi requisiti e struttura dati', priority: 'high', tags: ['architettura'], checklist: ['Definisci schema'] },
                    { title: 'Sviluppo componente UI', priority: 'medium', tags: ['frontend'], checklist: ['Responsive mobile', 'Tema Dark/Light'] },
                    { title: 'Test e commit su GitHub', priority: 'urgent', tags: ['qa'], checklist: ['Zero errori console'] }
                ]
            }
        ]
    };
    function el(tag, attrs, children) {
        const node = document.createElement(tag);
        if (attrs) {
            Object.entries(attrs).forEach(([k, v]) => {
                if (k === 'className') node.className = v;
                else if (k === 'text') node.textContent = v;
                else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
                else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
                else if (v !== false && v !== null && v !== undefined) node.setAttribute(k, v === true ? '' : v);
            });
        }
        if (children) {
            (Array.isArray(children) ? children : [children]).forEach(c => {
                if (c !== null && c !== undefined && c !== false) {
                    node.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(c) : c);
                }
            });
        }
        return node;
    }
    let state = loadState();
    let currentView = 'list';
    let filterSelection = { type: 'all', id: null };
    let activeTimerTaskId = null;
    let timerInterval = null;
    function loadState() {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            return saved ? JSON.parse(saved) : JSON.parse(JSON.stringify(DEFAULT_DATA));
        } catch (e) {
            return JSON.parse(JSON.stringify(DEFAULT_DATA));
        }
    }
    function saveState() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        renderAll();
    }
    const viewContainer = document.getElementById('tmViewContainer');
    const hierarchyTree = document.getElementById('tmHierarchyTree');
    const searchInput = document.getElementById('tmSearchInput');
    const priorityFilter = document.getElementById('tmPriorityFilter');
    const modalOverlay = document.getElementById('tmModalOverlay');
    const modalTitle = document.getElementById('tmModalTitle');
    const modalBody = document.getElementById('tmModalBody');
    if (!viewContainer) return;
    document.querySelectorAll('.tm-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            document.querySelectorAll('.tm-tab').forEach(t => t.classList.remove('is-active'));
            tab.classList.add('is-active');
            currentView = tab.dataset.view;
            renderMainView();
        });
    });
    searchInput.addEventListener('input', renderMainView);
    priorityFilter.addEventListener('change', renderMainView);
    function isTaskBlocked(task) {
        if (!task.dependsOn) return false;
        const dep = state.tasks.find(t => t.id === task.dependsOn);
        return dep && dep.status !== 'done';
    }
    function runAutomations(task) {
        state.automations.forEach(rule => {
            if (!rule.enabled) return;
            if (rule.triggerStatus === task.status && rule.addTag) {
                if (!task.tags.includes(rule.addTag)) {
                    task.tags.push(rule.addTag);
                }
            }
        });
    }
    function toggleTaskDone(taskId) {
        const task = state.tasks.find(t => t.id === taskId);
        if (!task) return;
        if (task.status !== 'done' && isTaskBlocked(task)) {
            alert('Attività bloccata! Completa prima il task da cui dipende.');
            return;
        }
        task.status = task.status === 'done' ? 'todo' : 'done';
        runAutomations(task);
        if (task.status === 'done' && task.recurrence && task.recurrence !== 'none') {
            const nextTask = JSON.parse(JSON.stringify(task));
            nextTask.id = 't-' + Date.now();
            nextTask.status = 'todo';
            nextTask.title = task.title + ' (Ricorrente)';
            nextTask.checklist = nextTask.checklist.map(c => ({ text: c.text, done: false }));
            state.tasks.push(nextTask);
        }
        saveState();
    }
    function getFilteredTasks() {
        let allowedListIds = null;
        if (filterSelection.type === 'list') {
            allowedListIds = [filterSelection.id];
        } else if (filterSelection.type === 'project') {
            allowedListIds = [];
            state.spaces.forEach(sp => {
                const pr = sp.projects.find(p => p.id === filterSelection.id);
                if (pr) pr.lists.forEach(l => allowedListIds.push(l.id));
            });
        } else if (filterSelection.type === 'space') {
            allowedListIds = [];
            const sp = state.spaces.find(s => s.id === filterSelection.id);
            if (sp) sp.projects.forEach(pr => pr.lists.forEach(l => allowedListIds.push(l.id)));
        }
        const query = searchInput.value.trim().toLowerCase();
        const prio = priorityFilter.value;
        return state.tasks.filter(t => {
            if (allowedListIds && !allowedListIds.includes(t.listId)) return false;
            if (prio !== 'all' && t.priority !== prio) return false;
            if (query) {
                const inTitle = t.title.toLowerCase().includes(query);
                const inTags = t.tags.some(tag => ('#' + tag).toLowerCase().includes(query));
                if (!inTitle && !inTags) return false;
            }
            return true;
        });
    }
    function renderHierarchy() {
        hierarchyTree.innerHTML = '';
        const allRow = el('div', {
            className: 'tm-tree-item' + (filterSelection.type === 'all' ? ' is-selected' : ''),
            onClick: () => {
                filterSelection = { type: 'all', id: null };
                renderAll();
            }
        }, [el('span', { text: '?? Tutti gli spazi' })]);
        hierarchyTree.appendChild(allRow);
        state.spaces.forEach(sp => {
            const spSel = filterSelection.type === 'space' && filterSelection.id === sp.id;
            const addProjBtn = el('button', {
                className: 'tm-mini-btn',
                title: 'Nuovo Progetto',
                text: '+',
                onClick: (e) => {
                    e.stopPropagation();
                    const name = prompt('Nome nuovo Progetto:');
                    if (!name) return;
                    sp.projects.push({
                        id: 'pr-' + Date.now(),
                        name: name,
                        lists: [{ id: 'ls-' + Date.now(), name: 'Generale' }]
                    });
                    saveState();
                }
            });
            const spRow = el('div', {
                className: 'tm-tree-item' + (spSel ? ' is-selected' : ''),
                onClick: () => {
                    filterSelection = { type: 'space', id: sp.id };
                    renderAll();
                }
            }, [
                el('span', { text: '?? ' + sp.name }),
                el('span', { className: 'tm-tree-actions' }, [addProjBtn])
            ]);
            hierarchyTree.appendChild(spRow);
            sp.projects.forEach(pr => {
                const prSel = filterSelection.type === 'project' && filterSelection.id === pr.id;
                const addListBtn = el('button', {
                    className: 'tm-mini-btn',
                    title: 'Nuova Lista',
                    text: '+',
                    onClick: (e) => {
                        e.stopPropagation();
                        const name = prompt('Nome nuova Lista:');
                        if (!name) return;
                        pr.lists.push({ id: 'ls-' + Date.now(), name: name });
                        saveState();
                    }
                });
                const prRow = el('div', {
                    className: 'tm-tree-item tm-tree-project' + (prSel ? ' is-selected' : ''),
                    onClick: () => {
                        filterSelection = { type: 'project', id: pr.id };
                        renderAll();
                    }
                }, [
                    el('span', { text: '?? ' + pr.name }),
                    el('span', { className: 'tm-tree-actions' }, [addListBtn])
                ]);
                hierarchyTree.appendChild(prRow);
                pr.lists.forEach(ls => {
                    const lsSel = filterSelection.type === 'list' && filterSelection.id === ls.id;
                    const lsRow = el('div', {
                        className: 'tm-tree-item tm-tree-list' + (lsSel ? ' is-selected' : ''),
                        onClick: () => {
                            filterSelection = { type: 'list', id: ls.id };
                            renderAll();
                        }
                    }, [el('span', { text: '• ' + ls.name })]);
                    hierarchyTree.appendChild(lsRow);
                });
            });
        });
    }
    document.getElementById('tmAddSpaceBtn').addEventListener('click', () => {
        const name = prompt('Nome nuovo Spazio (es. Minecraft, Lavoro, Casa):');
        if (!name) return;
        state.spaces.push({
            id: 'sp-' + Date.now(),
            name: name,
            projects: [{
                id: 'pr-' + Date.now(),
                name: 'Progetto Base',
                lists: [{ id: 'ls-' + Date.now(), name: 'Da Fare' }]
            }]
        });
        saveState();
    });
    function updateBreadcrumb() {
        const bc = document.getElementById('tmBreadcrumb');
        const title = document.getElementById('tmCurrentTitle');
        if (filterSelection.type === 'all') {
            bc.textContent = 'Panoramica Globale';
            title.textContent = 'Tutte le attività';
            return;
        }
        state.spaces.forEach(sp => {
            if (filterSelection.type === 'space' && sp.id === filterSelection.id) {
                bc.textContent = 'Spazio';
                title.textContent = sp.name;
            }
            sp.projects.forEach(pr => {
                if (filterSelection.type === 'project' && pr.id === filterSelection.id) {
                    bc.textContent = sp.name;
                    title.textContent = pr.name;
                }
                pr.lists.forEach(ls => {
                    if (filterSelection.type === 'list' && ls.id === filterSelection.id) {
                        bc.textContent = sp.name + ' / ' + pr.name;
                        title.textContent = ls.name;
                    }
                });
            });
        });
    }
    function updateProgress() {
        const tasks = getFilteredTasks();
        const total = tasks.length;
        const done = tasks.filter(t => t.status === 'done').length;
        const milestones = tasks.filter(t => t.isMilestone).length;
        const pct = total ? Math.round((done / total) * 100) : 0;
        document.getElementById('tmProgressPercent').textContent = pct + '%';
        document.getElementById('tmProgressBar').style.width = pct + '%';
        document.getElementById('tmTaskCountMeta').textContent = done + '/' + total + ' completati';
        document.getElementById('tmMilestoneMeta').textContent = '? ' + milestones + ' Milestone';
    }
    function formatTime(sec) {
        const m = Math.floor(sec / 60);
        const s = sec % 60;
        return m + 'm ' + s + 's';
    }
    function toggleTimer(taskId) {
        if (activeTimerTaskId === taskId) {
            clearInterval(timerInterval);
            activeTimerTaskId = null;
            saveState();
        } else {
            clearInterval(timerInterval);
            activeTimerTaskId = taskId;
            timerInterval = setInterval(() => {
                const t = state.tasks.find(x => x.id === taskId);
                if (t) {
                    t.timeSpentSec += 1;
                    renderMainView();
                }
            }, 1000);
            renderMainView();
        }
    }
    function renderMainView() {
        updateProgress();
        viewContainer.innerHTML = '';
        const tasks = getFilteredTasks();
        if (currentView === 'list') renderListView(tasks);
        else if (currentView === 'kanban') renderKanbanView(tasks);
        else if (currentView === 'gantt') renderGanttView(tasks);
        else if (currentView === 'table') renderTableView(tasks);
    }
    function renderListView(tasks) {
        const rootTasks = tasks.filter(t => !t.parentId);
        if (!rootTasks.length) {
            viewContainer.appendChild(el('p', {
                style: { color: 'var(--text-muted)' },
                text: 'Nessuna attività trovata. Crea un nuovo task o usa un modello.'
            }));
            return;
        }
        const listWrap = el('div', { className: 'tm-task-list' });
        const buildTaskNode = (t) => {
            const blocked = isTaskBlocked(t);
            const subtasks = tasks.filter(sub => sub.parentId === t.id);
            const checkDone = t.checklist.filter(c => c.done).length;
            const isTimerRunning = activeTimerTaskId === t.id;
            const badges = [
                el('span', { className: 'tm-pill tm-pill-accent', text: t.priority.toUpperCase() })
            ];
            if (blocked) badges.push(el('span', { className: 'tm-pill tm-pill-blocked', text: '?? Bloccato' }));
            if (t.isMilestone) badges.push(el('span', { className: 'tm-pill tm-pill-milestone', text: '? Milestone' }));
            if (t.recurrence !== 'none') badges.push(el('span', { className: 'tm-pill', text: '? ' + t.recurrence }));
            if (t.checklist.length) badges.push(el('span', { className: 'tm-pill', text: '? ' + checkDone + '/' + t.checklist.length }));
            t.customFields.forEach(cf => {
                badges.push(el('span', { className: 'tm-pill' }, [cf.key + ': ', el('strong', { text: cf.value })]));
            });
            t.tags.forEach(tag => {
                badges.push(el('span', { className: 'tm-pill', text: '#' + tag }));
            });
            const row = el('div', {
                className: 'tm-task-row' + (t.status === 'done' ? ' is-done' : '') + (blocked ? ' is-blocked' : '')
            }, [
                el('div', { className: 'tm-task-left' }, [
                    el('input', {
                        type: 'checkbox',
                        className: 'tm-checkbox',
                        checked: t.status === 'done',
                        onChange: () => toggleTaskDone(t.id)
                    }),
                    el('div', { className: 'tm-task-info' }, [
                        el('div', {
                            className: 'tm-task-title',
                            text: (t.isMilestone ? '? ' : '') + t.title,
                            onClick: () => openTaskModal(t.id)
                        }),
                        el('div', { className: 'tm-badges' }, badges)
                    ])
                ]),
                el('div', { style: { display: 'flex', gap: '0.4rem', alignItems: 'center' } }, [
                    el('button', {
                        className: 'btn-ghost',
                        title: 'Time Tracking',
                        text: (isTimerRunning ? '? ' : '? ') + formatTime(t.timeSpentSec),
                        onClick: () => toggleTimer(t.id)
                    }),
                    el('button', {
                        className: 'btn-ghost',
                        title: 'Aggiungi Sotto-attività',
                        text: '+ Sub',
                        onClick: () => openTaskModal(null, t.id)
                    }),
                    el('button', {
                        className: 'btn-ghost',
                        text: 'Modifica',
                        onClick: () => openTaskModal(t.id)
                    })
                ])
            ]);
            const wrapper = el('div', null, [row]);
            if (subtasks.length) {
                const subWrap = el('div', { className: 'tm-subtasks-wrap' }, subtasks.map(buildTaskNode));
                wrapper.appendChild(subWrap);
            }
            return wrapper;
        };
        rootTasks.forEach(t => listWrap.appendChild(buildTaskNode(t)));
        viewContainer.appendChild(listWrap);
    }
    function renderKanbanView(tasks) {
        const cols = [
            { id: 'ideas', label: '?? Idee' },
            { id: 'todo', label: '?? Da Fare / Risorse' },
            { id: 'in_progress', label: '?? In Corso' },
            { id: 'testing', label: '?? Da Testare' },
            { id: 'done', label: '? Completato' }
        ];
        const board = el('div', { className: 'tm-kanban-board' });
        cols.forEach(col => {
            const colTasks = tasks.filter(t => t.status === col.id);
            const colEl = el('div', {
                className: 'tm-kanban-col',
                onDragover: e => e.preventDefault(),
                onDrop: e => {
                    e.preventDefault();
                    const taskId = e.dataTransfer.getData('text/plain');
                    const task = state.tasks.find(t => t.id === taskId);
                    if (!task) return;
                    if (col.id === 'done' && isTaskBlocked(task)) {
                        alert('Task bloccato da una dipendenza non completata.');
                        return;
                    }
                    task.status = col.id;
                    runAutomations(task);
                    saveState();
                }
            }, [
                el('div', { className: 'tm-kanban-col-header' }, [
                    el('span', { text: col.label }),
                    el('span', { text: String(colTasks.length) })
                ])
            ]);
            colTasks.forEach(t => {
                const badges = [el('span', { className: 'tm-pill tm-pill-accent', text: t.priority })];
                if (isTaskBlocked(t)) badges.push(el('span', { className: 'tm-pill tm-pill-blocked', text: '??' }));
                t.tags.forEach(tag => badges.push(el('span', { className: 'tm-pill', text: '#' + tag })));
                const card = el('div', {
                    className: 'tm-kanban-card',
                    draggable: true,
                    onDragstart: e => e.dataTransfer.setData('text/plain', t.id),
                    onClick: () => openTaskModal(t.id)
                }, [
                    el('strong', { text: (t.isMilestone ? '? ' : '') + t.title }),
                    el('div', { className: 'tm-badges' }, badges)
                ]);
                colEl.appendChild(card);
            });
            board.appendChild(colEl);
        });
        viewContainer.appendChild(board);
    }
    function renderGanttView(tasks) {
        if (!tasks.length) {
            viewContainer.appendChild(el('p', {
                style: { color: 'var(--text-muted)' },
                text: 'Nessun task da mostrare nella timeline.'
            }));
            return;
        }
        const dates = tasks.flatMap(t => [new Date(t.startDate || '2026-12-11'), new Date(t.dueDate || '2026-12-15')]);
        const minTime = Math.min(...dates);
        const maxTime = Math.max(...dates) + 86400000;
        const totalSpan = Math.max(maxTime - minTime, 86400000);
        const ganttList = el('div', { className: 'tm-gantt-list' });
        tasks.forEach(t => {
            const s = new Date(t.startDate || '2026-12-11').getTime();
            const e = new Date(t.dueDate || '2026-12-13').getTime() + 86400000;
            const leftPct = Math.max(0, ((s - minTime) / totalSpan) * 100);
            const widthPct = Math.max(10, ((e - s) / totalSpan) * 100);
            const row = el('div', { className: 'tm-gantt-row' }, [
                el('div', {
                    style: { fontSize: '0.85rem', fontWeight: '600', cursor: 'pointer' },
                    text: (isTaskBlocked(t) ? '?? ' : '') + t.title,
                    onClick: () => openTaskModal(t.id)
                }),
                el('div', { className: 'tm-gantt-track' }, [
                    el('div', {
                        className: 'tm-gantt-bar',
                        style: { left: leftPct + '%', width: widthPct + '%' },
                        text: (t.startDate || '') + ' ? ' + (t.dueDate || '')
                    })
                ])
            ]);
            ganttList.appendChild(row);
        });
        viewContainer.appendChild(ganttList);
    }
    function renderTableView(tasks) {
        let totalNumeric = 0;
        tasks.forEach(t => {
            t.customFields.forEach(cf => {
                const num = parseFloat(cf.value);
                if (!isNaN(num)) totalNumeric += num;
            });
        });
        const thead = el('thead', null, [
            el('tr', null, ['Attività', 'Stato', 'Priorità', 'Campi Personalizzati', 'Checklist', 'Tempo'].map(h => el('th', { text: h })))
        ]);
        const tbody = el('tbody', null, tasks.map(t => {
            const cfText = t.customFields.map(c => c.key + ': ' + c.value).join(' | ') || '-';
            const chkDone = t.checklist.filter(c => c.done).length;
            return el('tr', null, [
                el('td', null, [el('strong', { style: { cursor: 'pointer' }, text: t.title, onClick: () => openTaskModal(t.id) })]),
                el('td', { text: t.status }),
                el('td', { text: t.priority }),
                el('td', { text: cfText }),
                el('td', { text: chkDone + '/' + t.checklist.length }),
                el('td', { text: formatTime(t.timeSpentSec) })
            ]);
        }));
        const tfoot = el('tfoot', null, [
            el('tr', null, [
                el('td', { colspan: '3', text: 'Totale Risorse / SU Calcolate: ' + totalNumeric }),
                el('td', { colspan: '3', text: 'Task totali: ' + tasks.length })
            ])
        ]);
        const wrap = el('div', { className: 'tm-table-wrap' }, [
            el('table', { className: 'tm-table' }, [thead, tbody, tfoot])
        ]);
        viewContainer.appendChild(wrap);
    }
    function openTaskModal(taskId = null, parentId = null) {
        const existing = taskId ? state.tasks.find(t => t.id === taskId) : null;
        const allLists = [];
        state.spaces.forEach(sp => sp.projects.forEach(pr => pr.lists.forEach(ls => {
            allLists.push({ id: ls.id, label: sp.name + ' > ' + pr.name + ' > ' + ls.name });
        })));
        const defaultListId = existing ? existing.listId : (filterSelection.type === 'list' ? filterSelection.id : (allLists[0] ? allLists[0].id : ''));
        const cfString = existing ? existing.customFields.map(c => c.key + ':' + c.value).join(', ') : '';
        const chkString = existing ? existing.checklist.map(c => (c.done ? '[x] ' : '') + c.text).join('\n') : '';
        const linksString = existing ? existing.links.join(', ') : '';
        modalTitle.textContent = existing ? 'Modifica Attività' : (parentId ? 'Nuova Sotto-attività' : 'Nuova Attività');
        modalBody.innerHTML = '';
        const fTitle = el('input', { type: 'text', className: 'tm-input', required: true, value: existing ? existing.title : '' });
        const fList = el('select', { className: 'mode-select' }, allLists.map(l =>
            el('option', { value: l.id, selected: l.id === defaultListId, text: l.label })
        ));
        const statuses = [
            { v: 'ideas', l: 'Idee' },
            { v: 'todo', l: 'Da Fare' },
            { v: 'in_progress', l: 'In Corso' },
            { v: 'testing', l: 'Da Testare' },
            { v: 'done', l: 'Completato' }
        ];
        const fStatus = el('select', { className: 'mode-select' }, statuses.map(s =>
            el('option', { value: s.v, selected: (existing ? existing.status : 'todo') === s.v, text: s.l })
        ));
        const priorities = [
            { v: 'urgent', l: 'Urgente' },
            { v: 'high', l: 'Alta' },
            { v: 'medium', l: 'Media' },
            { v: 'low', l: 'Bassa' }
        ];
        const fPriority = el('select', { className: 'mode-select' }, priorities.map(p =>
            el('option', { value: p.v, selected: (existing ? existing.priority : 'medium') === p.v, text: p.l })
        ));
        const depOptions = [el('option', { value: '', text: 'Nessuna dipendenza' })];
        state.tasks.filter(t => t.id !== taskId).forEach(t => {
            depOptions.push(el('option', { value: t.id, selected: existing && existing.dependsOn === t.id, text: t.title }));
        });
        const fDepends = el('select', { className: 'mode-select' }, depOptions);
        const fStart = el('input', { type: 'date', className: 'tm-input', value: existing ? existing.startDate : '2026-12-11' });
        const fDue = el('input', { type: 'date', className: 'tm-input', value: existing ? existing.dueDate : '2026-12-15' });
        const recurrences = [
            { v: 'none', l: 'Nessuna' },
            { v: 'daily', l: 'Giornaliera' },
            { v: 'weekly', l: 'Settimanale' }
        ];
        const fRecurrence = el('select', { className: 'mode-select' }, recurrences.map(r =>
            el('option', { value: r.v, selected: (existing ? existing.recurrence : 'none') === r.v, text: r.l })
        ));
        const fMilestone = el('input', { type: 'checkbox', checked: existing && existing.isMilestone });
        const fTags = el('input', { type: 'text', className: 'tm-input', value: existing ? existing.tags.join(', ') : '' });
        const fCustom = el('input', { type: 'text', className: 'tm-input', value: cfString });
        const fChecklist = el('textarea', { className: 'tm-textarea', rows: '3', text: chkString });
        const fLinks = el('input', { type: 'text', className: 'tm-input', value: linksString });
        const fGithub = el('input', { type: 'text', className: 'tm-input', placeholder: 'es. issue #14 o commit 8f3a1c', value: existing ? existing.githubRef : '' });
        const fNotes = el('textarea', { className: 'tm-textarea', rows: '2', text: existing ? existing.notes : '' });
        const fieldGroup = (label, control, isFull) => el('div', { className: 'tm-form-group' + (isFull ? ' full' : '') }, [
            el('label', { text: label }),
            control
        ]);
        const actions = [];
        if (existing) {
            actions.push(el('button', {
                type: 'button',
                className: 'btn-ghost',
                style: { color: '#ef4444' },
                text: 'Elimina Task',
                onClick: () => {
                    state.tasks = state.tasks.filter(t => t.id !== existing.id && t.parentId !== existing.id);
                    closeModal();
                    saveState();
                }
            }));
        }
        actions.push(el('button', { type: 'submit', className: 'btn-primary', text: 'Salva Attività' }));
        const form = el('form', {
            className: 'tm-form-grid',
            onSubmit: e => {
                e.preventDefault();
                const customFields = fCustom.value.split(',').map(p => p.trim()).filter(Boolean).map(pair => {
                    const idx = pair.indexOf(':');
                    return idx > -1 ? { key: pair.slice(0, idx).trim(), value: pair.slice(idx + 1).trim() } : { key: 'Info', value: pair };
                });
                const checklist = fChecklist.value.split('\n').map(l => l.trim()).filter(Boolean).map(line => {
                    const isDone = line.toLowerCase().startsWith('[x]');
                    return { text: isDone ? line.slice(3).trim() : line, done: isDone };
                });
                const tags = fTags.value.split(',').map(t => t.trim().replace(/^#/, '')).filter(Boolean);
                const links = fLinks.value.split(',').map(l => l.trim()).filter(Boolean);
                const taskObj = {
                    id: existing ? existing.id : 't-' + Date.now(),
                    listId: fList.value,
                    parentId: existing ? existing.parentId : parentId,
                    title: fTitle.value.trim(),
                    status: fStatus.value,
                    priority: fPriority.value,
                    tags: tags,
                    customFields: customFields,
                    dependsOn: fDepends.value,
                    recurrence: fRecurrence.value,
                    isMilestone: fMilestone.checked,
                    startDate: fStart.value,
                    dueDate: fDue.value,
                    timeSpentSec: existing ? existing.timeSpentSec : 0,
                    checklist: checklist,
                    links: links,
                    githubRef: fGithub.value.trim(),
                    notes: fNotes.value.trim()
                };
                runAutomations(taskObj);
                if (existing) {
                    const idx = state.tasks.findIndex(t => t.id === existing.id);
                    state.tasks[idx] = taskObj;
                } else {
                    state.tasks.push(taskObj);
                }
                closeModal();
                saveState();
            }
        }, [
            fieldGroup('Titolo Attività', fTitle, true),
            fieldGroup('Lista di Destinazione', fList, false),
            fieldGroup('Stato', fStatus, false),
            fieldGroup('Priorità', fPriority, false),
            fieldGroup('Dipende da (Blocca finché non completato)', fDepends, false),
            fieldGroup('Data Inizio', fStart, false),
            fieldGroup('Scadenza', fDue, false),
            fieldGroup('Ricorrenza', fRecurrence, false),
            el('div', { className: 'tm-form-group', style: { justifyContent: 'center' } }, [
                el('label', { style: { display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' } }, [
                    fMilestone,
                    ' ? Contrassegna come Milestone'
                ])
            ]),
            fieldGroup('Tag (separati da virgola, es: redstone, frontend)', fTags, true),
            fieldGroup('Campi Personalizzati (es. Stress Units (SU): 1024, Versione: 1.20)', fCustom, true),
            fieldGroup('Checklist Materiali / Passaggi (uno per riga; usa [x] per completato)', fChecklist, true),
            fieldGroup('Link Wiki / Schematic / YouTube (separati da virgola)', fLinks, true),
            fieldGroup('Riferimento GitHub (Commit / Issue)', fGithub, true),
            fieldGroup('Note', fNotes, true),
            el('div', { className: 'tm-form-group full', style: { flexDirection: 'row', justifyContent: 'flex-end', gap: '0.75rem' } }, actions)
        ]);
        modalBody.appendChild(form);
        modalOverlay.classList.add('is-open');
    }
    function closeModal() {
        modalOverlay.classList.remove('is-open');
    }
    document.getElementById('tmCloseModalBtn').addEventListener('click', closeModal);
    modalOverlay.addEventListener('click', e => {
        if (e.target === modalOverlay) closeModal();
    });
    document.getElementById('tmNewTaskBtn').addEventListener('click', () => openTaskModal());
    document.getElementById('tmTemplatesBtn').addEventListener('click', () => {
        modalTitle.textContent = 'Modelli Preimpostati (Templates)';
        modalBody.innerHTML = '';
        state.templates.forEach(tpl => {
            const card = el('div', { className: 'tm-task-row', style: { marginBottom: '0.75rem' } }, [
                el('div', null, [
                    el('strong', { text: '?? ' + tpl.name }),
                    el('p', { style: { fontSize: '0.82rem', color: 'var(--text-muted)' }, text: 'Genera ' + tpl.tasks.length + ' attività con checklist inclusa' })
                ]),
                el('button', {
                    className: 'btn-primary',
                    text: 'Applica Modello',
                    onClick: () => {
                        const targetList = filterSelection.type === 'list'
                            ? filterSelection.id
                            : state.spaces[0].projects[0].lists[0].id;
                        if (targetList) {
                            tpl.tasks.forEach((item, idx) => {
                                state.tasks.push({
                                    id: 't-' + Date.now() + '-' + idx,
                                    listId: targetList,
                                    parentId: null,
                                    title: item.title,
                                    status: 'todo',
                                    priority: item.priority,
                                    tags: [...item.tags],
                                    customFields: [],
                                    dependsOn: '',
                                    recurrence: 'none',
                                    isMilestone: false,
                                    startDate: '2026-12-11',
                                    dueDate: '2026-12-16',
                                    timeSpentSec: 0,
                                    checklist: item.checklist.map(c => ({ text: c, done: false })),
                                    links: [],
                                    githubRef: '',
                                    notes: 'Creato da modello: ' + tpl.name
                                });
                            });
                            closeModal();
                            saveState();
                        }
                    }
                })
            ]);
            modalBody.appendChild(card);
        });
        modalOverlay.classList.add('is-open');
    });
    document.getElementById('tmAutomationsBtn').addEventListener('click', () => {
        modalTitle.textContent = 'Regole Automazione (If-Then)';
        modalBody.innerHTML = '';
        state.automations.forEach(r => {
            const row = el('div', { className: 'tm-task-row', style: { marginBottom: '0.6rem' } }, [
                el('span', null, ['SE stato diventa ', el('strong', { text: r.triggerStatus }), ' ? aggiungi tag ', el('strong', { text: '#' + r.addTag })]),
                el('input', {
                    type: 'checkbox',
                    checked: r.enabled,
                    onChange: e => {
                        r.enabled = e.target.checked;
                        saveState();
                    }
                })
            ]);
            modalBody.appendChild(row);
        });
        const rStatus = el('select', { className: 'mode-select' }, [
            el('option', { value: 'done', text: 'Stato: Completato' }),
            el('option', { value: 'testing', text: 'Stato: Da Testare' }),
            el('option', { value: 'in_progress', text: 'Stato: In Corso' })
        ]);
        const rTag = el('input', { type: 'text', className: 'tm-input', placeholder: 'Tag da aggiungere (es. verificato)', required: true });
        const ruleForm = el('form', {
            style: { marginTop: '1rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' },
            onSubmit: e => {
                e.preventDefault();
                state.automations.push({
                    id: 'auto-' + Date.now(),
                    name: 'Regola personalizzata',
                    triggerStatus: rStatus.value,
                    addTag: rTag.value.trim().replace(/^#/, ''),
                    enabled: true
                });
                closeModal();
                saveState();
            }
        }, [
            rStatus,
            rTag,
            el('button', { type: 'submit', className: 'btn-primary', text: '+ Aggiungi Regola' })
        ]);
        modalBody.appendChild(ruleForm);
        modalOverlay.classList.add('is-open');
    });
    document.getElementById('tmAiDecomposeBtn').addEventListener('click', () => {
        const idea = prompt('Descrivi un obiettivo complesso (es. "Fabbrica automatica di Ferro Create" oppure "App meteo in React"):');
        if (!idea) return;
        const targetList = filterSelection.type === 'list'
            ? filterSelection.id
            : state.spaces[0].projects[0].lists[0].id;
        const isCreate = /create|farm|ferro|andesite|treno|redstone|minecraft/i.test(idea);
        const parentId = 't-' + Date.now();
        state.tasks.push({
            id: parentId,
            listId: targetList,
            parentId: null,
            title: '?? ' + idea,
            status: 'in_progress',
            priority: 'high',
            tags: [isCreate ? 'minecraft-create' : 'sviluppo', 'piano-smart'],
            customFields: isCreate
                ? [{ key: 'Stress Units (SU)', value: 'Da calcolare' }]
                : [{ key: 'Stima', value: '3 step' }],
            dependsOn: '',
            recurrence: 'none',
            isMilestone: true,
            startDate: '2026-12-11',
            dueDate: '2026-12-18',
            timeSpentSec: 0,
            checklist: isCreate
                ? [{ text: 'Andesite Casing e Shaft', done: false }, { text: 'Ingranaggi e Cinghie', done: false }]
                : [{ text: 'Definizione API e Dati', done: false }, { text: 'Test funzionali', done: false }],
            links: [],
            githubRef: '',
            notes: 'Generato automaticamente dallo scompositore smart.'
        });
        const steps = isCreate
            ? ['1. Prototipo e calcolo SU in Creativa', '2. Raccolta risorse e crafting componenti', '3. Assemblaggio linea e test produzione']
            : ['1. Progettazione architettura e dati', '2. Implementazione logica e interfaccia', '3. Verifica edge-case e deploy'];
        steps.forEach((stepTitle, i) => {
            state.tasks.push({
                id: parentId + '-sub-' + i,
                listId: targetList,
                parentId: parentId,
                title: stepTitle,
                status: 'todo',
                priority: 'medium',
                tags: [],
                customFields: [],
                dependsOn: i > 0 ? parentId + '-sub-' + (i - 1) : '',
                recurrence: 'none',
                isMilestone: false,
                startDate: '2026-12-11',
                dueDate: '2026-12-16',
                timeSpentSec: 0,
                checklist: [],
                links: [],
                githubRef: '',
                notes: ''
            });
        });
        saveState();
    });
    document.getElementById('tmExportBtn').addEventListener('click', () => {
        const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'task-manager-backup-' + new Date().toISOString().slice(0, 10) + '.json';
        a.click();
        URL.revokeObjectURL(url);
    });
    document.getElementById('tmImportInput').addEventListener('change', e => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = ev => {
            try {
                const imported = JSON.parse(ev.target.result);
                if (imported.spaces && imported.tasks) {
                    state = imported;
                    saveState();
                }
            } catch (err) {
                alert('File JSON non valido.');
            }
        };
        reader.readAsText(file);
    });
    function renderAll() {
        renderHierarchy();
        updateBreadcrumb();
        renderMainView();
    }
    renderAll();
})();
