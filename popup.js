const timer = document.getElementById("timer");
const startBtn = document.getElementById("startBtn");
const pauseBtn = document.getElementById("pauseBtn");
const resetBtn = document.getElementById("resetBtn");
const breakBtn = document.getElementById("breakBtn");
const timerMode = document.getElementById("timerMode");

const taskInput = document.getElementById("taskInput");
const addTaskBtn = document.getElementById("addTaskBtn");
const taskList = document.getElementById("taskList");

const notes = document.getElementById("notes");
const saveNotesBtn = document.getElementById("saveNotesBtn");

const sessionCount = document.getElementById("sessionCount");
const focusTime = document.getElementById("focusTime");

const FOCUS_SECONDS = 1500;
const BREAK_SECONDS = 300;

let timerState = {
    running: false,
    remaining: FOCUS_SECONDS,
    endTime: null,
    mode: "focus"
};

let tasks = [];

function displayTimer(seconds) {
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;

    timer.textContent =
        String(minutes).padStart(2, "0") + ":" +
        String(secs).padStart(2, "0");
}

function updateTimer() {
    const remaining = timerState.running
        ? Math.max(0, Math.ceil(
            (timerState.endTime - Date.now()) / 1000
        ))
        : timerState.remaining;

    displayTimer(remaining);

    timerMode.textContent = timerState.mode === "break"
        ? "☕ Break Timer"
        : "🎯 Focus Timer";
}

async function saveTimer() {
    await chrome.storage.local.set({ timerState });
}

// Start timer
startBtn.addEventListener("click", async () => {
    if (timerState.running) return;

    timerState.running = true;
    timerState.endTime =
        Date.now() + timerState.remaining * 1000;

    await saveTimer();

    await chrome.alarms.create("focusTimer", {
        when: timerState.endTime
    });

    if (timerState.mode === "focus") {
        await chrome.runtime.sendMessage({ action: "block" });
    }

    updateTimer();
});

// Pause timer
pauseBtn.addEventListener("click", async () => {
    if (!timerState.running) return;

    timerState.remaining = Math.max(
        1,
        Math.ceil((timerState.endTime - Date.now()) / 1000)
    );

    timerState.running = false;
    timerState.endTime = null;

    await chrome.alarms.clear("focusTimer");
    await saveTimer();

    await chrome.runtime.sendMessage({ action: "unblock" });

    updateTimer();
});

// Reset timer
resetBtn.addEventListener("click", async () => {
    await chrome.alarms.clear("focusTimer");

    timerState = {
        running: false,
        remaining: FOCUS_SECONDS,
        endTime: null,
        mode: "focus"
    };

    await saveTimer();
    await chrome.runtime.sendMessage({ action: "unblock" });

    updateTimer();
});

// Switch to break mode
breakBtn.addEventListener("click", async () => {
    await chrome.alarms.clear("focusTimer");

    timerState = {
        running: false,
        remaining: BREAK_SECONDS,
        endTime: null,
        mode: "break"
    };

    await saveTimer();
    await chrome.runtime.sendMessage({ action: "unblock" });

    updateTimer();
});

// Save tasks
async function saveTasks() {
    await chrome.storage.local.set({ tasks });
}

// Display tasks
function renderTasks() {
    taskList.innerHTML = "";

    tasks.forEach((task, index) => {
        const li = document.createElement("li");

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = task.completed;

        const span = document.createElement("span");
        span.textContent = task.text;

        if (task.completed) {
            span.style.textDecoration = "line-through";
        }

        checkbox.addEventListener("change", async () => {
            tasks[index].completed = checkbox.checked;
            await saveTasks();
            renderTasks();
        });

        const deleteBtn = document.createElement("button");
        deleteBtn.textContent = "✕";
        deleteBtn.style.background = "#dc2626";

        deleteBtn.addEventListener("click", async () => {
            tasks.splice(index, 1);
            await saveTasks();
            renderTasks();
        });

        li.append(checkbox, span, deleteBtn);
        taskList.appendChild(li);
    });
}

// Add task
async function addTask() {
    const text = taskInput.value.trim();

    if (!text) return;

    tasks.push({
        text: text,
        completed: false
    });

    taskInput.value = "";

    await saveTasks();
    renderTasks();
}

addTaskBtn.addEventListener("click", addTask);

taskInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
        addTask();
    }
});

// Save notes
saveNotesBtn.addEventListener("click", async () => {
    await chrome.storage.local.set({
        savedNotes: notes.value
    });

    saveNotesBtn.textContent = "✓ Saved";

    setTimeout(() => {
        saveNotesBtn.textContent = "Save Notes";
    }, 1500);
});

// Load saved data
async function loadData() {
    const data = await chrome.storage.local.get([
        "timerState",
        "tasks",
        "savedNotes",
        "sessionCount",
        "focusTime"
    ]);

    if (data.timerState) {
        timerState = data.timerState;
    }

    tasks = data.tasks || [];
    notes.value = data.savedNotes || "";

    sessionCount.textContent = data.sessionCount || 0;
    focusTime.textContent = data.focusTime || 0;

    renderTasks();
    updateTimer();
}

setInterval(updateTimer, 1000);

chrome.storage.onChanged.addListener((changes) => {
    if (changes.timerState) {
        timerState = changes.timerState.newValue;
        updateTimer();
    }

    if (changes.sessionCount) {
        sessionCount.textContent = changes.sessionCount.newValue;
    }

    if (changes.focusTime) {
        focusTime.textContent = changes.focusTime.newValue;
    }
});

loadData();
// Export notes buttons
const exportTxtBtn = document.getElementById("exportTxtBtn");
const exportPdfBtn = document.getElementById("exportPdfBtn");
const notesStatus = document.getElementById("notesStatus");
const completeBtn = document.getElementById("completeBtn");

// Show notes status
function showNotesStatus(message) {
    notesStatus.textContent = message;

    setTimeout(() => {
        notesStatus.textContent = "";
    }, 3000);
}

// Generate file name
function getNotesFileName() {
    const date = new Date().toISOString().slice(0, 10);

    return `FocusFlow-Notes-${date}`;
}

// Export notes as TXT
exportTxtBtn.addEventListener("click", () => {
    const text = notes.value.trim();

    if (!text) {
        showNotesStatus("Write some notes first.");
        return;
    }

    const blob = new Blob([text], {
        type: "text/plain"
    });

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download = `${getNotesFileName()}.txt`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => {
        URL.revokeObjectURL(url);
    }, 1000);

    showNotesStatus("TXT export started.");
});

// Export notes as PDF
exportPdfBtn.addEventListener("click", async () => {
    const text = notes.value.trim();

    if (!text) {
        showNotesStatus("Write some notes first.");
        return;
    }

    await chrome.storage.local.set({
        savedNotes: text,
        printNotes: text
    });

    await chrome.tabs.create({
        url: chrome.runtime.getURL("notes-print.html")
    });
});

// Project completion
completeBtn.addEventListener("click", async () => {
    if (timerState.mode !== "focus") {
        return;
    }

    await chrome.alarms.clear("focusTimer");

    const data = await chrome.storage.local.get([
        "sessionCount",
        "focusTime"
    ]);

    const elapsed = timerState.running
        ? Math.max(
            0,
            FOCUS_SECONDS - Math.ceil(
                (timerState.endTime - Date.now()) / 1000
            )
        )
        : FOCUS_SECONDS - timerState.remaining;

    const completedMinutes = Math.floor(elapsed / 60);

    timerState = {
        running: true,
        remaining: BREAK_SECONDS,
        endTime: Date.now() + BREAK_SECONDS * 1000,
        mode: "break"
    };

    await chrome.storage.local.set({
        timerState,
        sessionCount: (data.sessionCount || 0) + 1,
        focusTime: (data.focusTime || 0) + completedMinutes
    });

    await chrome.runtime.sendMessage({
        action: "unblock"
    });

    await chrome.alarms.create("focusTimer", {
        when: timerState.endTime
    });

    sessionCount.textContent = (data.sessionCount || 0) + 1;

    focusTime.textContent =
        (data.focusTime || 0) + completedMinutes;

    updateTimer();

    completeBtn.textContent = "🎉 Completed!";

    setTimeout(() => {
        completeBtn.textContent = "✅ Project Completed";
    }, 2000);
});
// Custom Website Blocker

const websiteInput =
    document.getElementById("websiteInput");

const addWebsiteBtn =
    document.getElementById("addWebsiteBtn");

const blockedWebsiteList =
    document.getElementById("blockedWebsiteList");

const blockerStatus =
    document.getElementById("blockerStatus");

const defaultBlockedSites = [
    "youtube.com",
    "youtu.be",
    "instagram.com",
    "facebook.com",
    "reddit.com"
];

let blockedSites = [];

// Show status
function showBlockerStatus(message) {
    blockerStatus.textContent = message;

    setTimeout(() => {
        blockerStatus.textContent = "";
    }, 2500);
}

// Save website list
async function saveBlockedSites() {
    await chrome.storage.local.set({
        blockedSites
    });

    await chrome.runtime.sendMessage({
        action: "refreshBlocklist"
    });
}

// Display websites
function renderBlockedSites() {
    blockedWebsiteList.innerHTML = "";

    blockedSites.forEach((site, index) => {
        const li = document.createElement("li");

        const span = document.createElement("span");
        span.textContent = "🌐 " + site;

        const removeBtn =
            document.createElement("button");

        removeBtn.textContent = "✕";

        removeBtn.addEventListener("click", async () => {
            blockedSites.splice(index, 1);

            await saveBlockedSites();

            renderBlockedSites();

            showBlockerStatus("Website removed!");
        });

        li.append(span, removeBtn);

        blockedWebsiteList.appendChild(li);
    });
}

// Add website
async function addWebsite() {
    let site = websiteInput.value.trim().toLowerCase();

    if (!site) return;

    try {
        if (!site.includes("://")) {
            site = "https://" + site;
        }

        const url = new URL(site);

        if (!["http:", "https:"].includes(url.protocol)) {
            throw new Error("Invalid website");
        }

        site = url.hostname.replace(/^www\./, "");

        if (!site.includes(".")) {
            throw new Error("Invalid website");
        }

        if (blockedSites.includes(site)) {
            showBlockerStatus("Website already exists!");
            return;
        }

        blockedSites.push(site);

        await saveBlockedSites();

        websiteInput.value = "";

        renderBlockedSites();

        showBlockerStatus("Website added!");

    } catch {
        showBlockerStatus("Enter a valid website.");
    }
}

addWebsiteBtn.addEventListener("click", addWebsite);

websiteInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        addWebsite();
    }
});

// Load saved websites
async function loadBlockedSites() {
    const data = await chrome.storage.local.get(
        "blockedSites"
    );

    blockedSites = data.blockedSites || defaultBlockedSites;

    await chrome.storage.local.set({
        blockedSites
    });

    renderBlockedSites();
}

loadBlockedSites();