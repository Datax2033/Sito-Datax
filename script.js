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

