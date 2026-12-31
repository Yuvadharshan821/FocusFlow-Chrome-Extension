const DEFAULT_SITES = [
    "youtube.com",
    "youtu.be",
    "instagram.com",
    "facebook.com",
    "reddit.com"
];

const FOCUS_SECONDS = 1500;
const BREAK_SECONDS = 300;

// Get saved websites
async function getBlockedSites() {
    const data = await chrome.storage.local.get("blockedSites");

    return data.blockedSites || DEFAULT_SITES;
}

// Block websites
async function blockWebsites() {
    const blockedSites = await getBlockedSites();

    const existingRules =
        await chrome.declarativeNetRequest.getDynamicRules();

    const rules = blockedSites.map((site, index) => ({
        id: index + 1,
        priority: 1,
        action: {
            type: "block"
        },
        condition: {
            requestDomains: [site],
            resourceTypes: ["main_frame"]
        }
    }));

    await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: existingRules.map(rule => rule.id),
        addRules: rules
    });

    console.log("Websites blocked!");
}

// Unblock websites
async function unblockWebsites() {
    const existingRules =
        await chrome.declarativeNetRequest.getDynamicRules();

    await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: existingRules.map(rule => rule.id)
    });

    console.log("Websites unblocked!");
}

// Check whether a website is blocked
async function isBlockedSite(url) {
    try {
        const hostname = new URL(url).hostname;
        const blockedSites = await getBlockedSites();

        return blockedSites.some(site =>
            hostname === site ||
            hostname.endsWith("." + site)
        );
    } catch {
        return false;
    }
}

// Check and redirect distracting tabs
async function checkTab(tabId, url) {
    if (!url || !(await isBlockedSite(url))) return;

    const { timerState } =
        await chrome.storage.local.get("timerState");

    if (
        timerState?.running &&
        timerState.mode === "focus" &&
        timerState.endTime > Date.now()
    ) {
        await chrome.tabs.update(tabId, {
            url: chrome.runtime.getURL("blocked.html")
        });
    }
}

// Detect website navigation
chrome.tabs.onUpdated.addListener(
    (tabId, changeInfo) => {
        if (changeInfo.url) {
            checkTab(tabId, changeInfo.url)
                .catch(console.error);
        }
    }
);

// Check already-open tabs
async function checkOpenTabs() {
    const tabs = await chrome.tabs.query({});

    for (const tab of tabs) {
        if (tab.url && tab.id !== undefined) {
            await checkTab(tab.id, tab.url)
                .catch(console.error);
        }
    }
}

// Extension installation
chrome.runtime.onInstalled.addListener(async () => {
    const data = await chrome.storage.local.get("blockedSites");

    if (!data.blockedSites) {
        await chrome.storage.local.set({
            blockedSites: DEFAULT_SITES
        });
    }

    console.log("FocusFlow installed!");
});

// Handle timer completion
chrome.alarms.onAlarm.addListener(async alarm => {
    if (alarm.name !== "focusTimer") return;

    const data = await chrome.storage.local.get([
        "timerState",
        "sessionCount",
        "focusTime"
    ]);

    const state = data.timerState;

    if (!state?.running) return;

    await unblockWebsites();

    // Break completed
    if (state.mode === "break") {
        await chrome.storage.local.set({
            timerState: {
                running: false,
                remaining: FOCUS_SECONDS,
                endTime: null,
                mode: "focus"
            }
        });

        chrome.notifications.create({
            type: "basic",
            iconUrl: "icons/icon128.png",
            title: "FocusFlow",
            message: "Break completed! Ready to focus?"
        });

        return;
    }

    // Focus session completed
    await chrome.storage.local.set({
        timerState: {
            running: false,
            remaining: BREAK_SECONDS,
            endTime: null,
            mode: "break"
        },
        sessionCount: (data.sessionCount || 0) + 1,
        focusTime: (data.focusTime || 0) + 25
    });

    chrome.notifications.create({
        type: "basic",
        iconUrl: "icons/icon128.png",
        title: "FocusFlow",
        message: "Focus session complete! Time for a break."
    });
});

// Receive messages from popup
chrome.runtime.onMessage.addListener(
    (message, sender, sendResponse) => {

        if (message.action === "block") {
            blockWebsites()
                .then(checkOpenTabs)
                .then(() => sendResponse({ success: true }))
                .catch(error => {
                    console.error(error);
                    sendResponse({ success: false });
                });

            return true;
        }

        if (message.action === "unblock") {
            unblockWebsites()
                .then(() => sendResponse({ success: true }))
                .catch(error => {
                    console.error(error);
                    sendResponse({ success: false });
                });

            return true;
        }

        if (message.action === "refreshBlocklist") {
            (async () => {
                const { timerState } =
                    await chrome.storage.local.get("timerState");

                if (
                    timerState?.running &&
                    timerState.mode === "focus" &&
                    timerState.endTime > Date.now()
                ) {
                    await blockWebsites();
                    await checkOpenTabs();
                } else {
                    await unblockWebsites();
                }

                sendResponse({ success: true });
            })().catch(error => {
                console.error(error);
                sendResponse({ success: false });
            });

            return true;
        }
    }
);