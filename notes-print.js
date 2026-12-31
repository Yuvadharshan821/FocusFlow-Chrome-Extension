async function loadNotes() {
    const data = await chrome.storage.local.get([
        "printNotes",
        "savedNotes"
    ]);

    document.getElementById("notesContent").textContent =
        data.printNotes || data.savedNotes || "";

    document.getElementById("date").textContent =
        "Date: " + new Date().toLocaleDateString();
}

document.getElementById("printBtn")
    .addEventListener("click", () => {
        window.print();
    });

loadNotes();