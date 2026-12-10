let workspaceFiles = {
  "index.html": `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <title>My Fluix Project</title>\n  <link rel="stylesheet" href="style.css" />\n</head>\n<body>\n  <h1>Hello from FluixIDE!</h1>\n  <script src="index.js"></script>\n</body>\n</html>\n`,
  "style.css": `body {\n  margin: 0;\n  padding: 2rem;\n  font-family: system-ui, sans-serif;\n  background: #0d1117;\n  color: #e6edf3;\n}\n`,
  "index.js": `console.log("FluixIDE workspace ready!");\n`,
  "README.md": `# FluixIDE Project\n\nSwitch between **index.html**, **style.css**, and **index.js** using the liquid navbar above!\n`,
};

let activeFile = "index.html";
let editor = null;
let ideToggle = null;
let fileLiquidNav = null;
let currentSyncCode = new URLSearchParams(window.location.search).get("code") || FluixCloud.generateSyncCode();

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("fluix_theme", theme);
  if (ideToggle) ideToggle.setTone(theme);
  if (fileLiquidNav) fileLiquidNav.setTone(theme);
  if (window.monaco && editor) {
    monaco.editor.setTheme(theme === "dark" ? "vs-dark" : "vs");
  }
}

const initialSavedTheme = localStorage.getItem("fluix_theme") || "dark";
applyTheme(initialSavedTheme);

ideToggle = mountLiquidToggle(document.getElementById("theme-toggle-slot"), {
  checked: initialSavedTheme === "dark",
  tone: initialSavedTheme,
  size: 24,
  sound: true,
  icons: { off: NimbusToggleIcons.sun, on: NimbusToggleIcons.moon },
  onCheckedChange: (isDark) => applyTheme(isDark ? "dark" : "light"),
});

function detectLanguage(filename) {
  const ext = filename.split(".").pop().toLowerCase();
  const map = {
    js: "javascript",
    ts: "typescript",
    html: "html",
    css: "css",
    json: "json",
    py: "python",
    md: "markdown",
  };
  return map[ext] || "plaintext";
}

function getFileNavMeta(filename) {
  const ext = filename.split(".").pop().toLowerCase();
  if (ext === "html") return { icon: NimbusIcons.html, fx: "glow" };
  if (ext === "css") return { icon: NimbusIcons.css, fx: "drop" };
  if (ext === "js" || ext === "ts") return { icon: NimbusIcons.js, fx: "spin" };
  if (ext === "md") return { icon: NimbusIcons.md, fx: "pop" };
  return { icon: NimbusIcons.file, fx: "pop" };
}

function buildNavItems() {
  return Object.keys(workspaceFiles).map((filename) => {
    const meta = getFileNavMeta(filename);
    return {
      label: filename,
      icon: meta.icon,
      fx: meta.fx,
    };
  });
}

function renderExplorerAndTabs(rebuildNavbar = true) {
  const fileList = document.getElementById("file-list");
  fileList.innerHTML = "";

  const filenames = Object.keys(workspaceFiles);
  filenames.forEach((filename) => {
    const li = document.createElement("li");
    li.className = `file-item ${filename === activeFile ? "active" : ""}`;
    li.innerHTML = `<i class="codicon codicon-file"></i> <span>${filename}</span>`;
    li.onclick = () => openFile(filename);
    fileList.appendChild(li);
  });

  const activeIndex = Math.max(0, filenames.indexOf(activeFile));
  const currentTone = document.documentElement.getAttribute("data-theme") || "dark";

  if (!fileLiquidNav) {
    fileLiquidNav = mountLiquidNavbar(document.getElementById("liquid-file-navbar"), {
      items: buildNavItems(),
      defaultActive: activeIndex,
      tone: currentTone,
      sound: true,
      onChange: (index, item) => {
        if (item && item.label !== activeFile) {
          openFile(item.label, false);
        }
      },
    });
  } else if (rebuildNavbar) {
    fileLiquidNav.setItems(buildNavItems(), activeIndex);
  } else {
    fileLiquidNav.setActive(activeIndex, true);
  }
}

function openFile(filename, syncNavbar = true) {
  if (editor && workspaceFiles[activeFile] !== undefined) {
    workspaceFiles[activeFile] = editor.getValue();
  }
  activeFile = filename;
  const lang = detectLanguage(filename);
  document.getElementById("active-lang-status").textContent = lang.toUpperCase();

  if (editor) {
    const model = monaco.editor.createModel(workspaceFiles[filename], lang);
    editor.setModel(model);
  }
  renderExplorerAndTabs(false);
  if (syncNavbar && fileLiquidNav) {
    const idx = Object.keys(workspaceFiles).indexOf(filename);
    if (idx !== -1) fileLiquidNav.setActive(idx, true);
  }
}

require.config({ paths: { vs: "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.58.0/min/vs" } });

require(["vs/editor/editor.main"], async function () {
  const loaded = await FluixCloud.loadProject(currentSyncCode);
  if (loaded) {
    workspaceFiles = loaded;
    activeFile = Object.keys(workspaceFiles)[0] || "index.html";
  }

  document.getElementById("sync-code-display").textContent = currentSyncCode;
  document.getElementById("modal-sync-code").textContent = currentSyncCode;
  document.getElementById("workspace-title").textContent = `FluixIDE [Codespaces: ${currentSyncCode}]`;

  const initialTheme = document.documentElement.getAttribute("data-theme") === "light" ? "vs" : "vs-dark";

  editor = monaco.editor.create(document.getElementById("editor-container"), {
    value: workspaceFiles[activeFile] || "",
    language: detectLanguage(activeFile),
    theme: initialTheme,
    automaticLayout: true,
    fontSize: 14,
    minimap: { enabled: true },
  });

  editor.onDidChangeModelContent(() => {
    workspaceFiles[activeFile] = editor.getValue();
  });

  renderExplorerAndTabs(true);
});

document.getElementById("new-file-btn").onclick = () => {
  const name = prompt("Enter new file name (e.g. app.js):");
  if (!name || workspaceFiles[name]) return;
  workspaceFiles[name] = "";
  openFile(name, false);
  renderExplorerAndTabs(true);
};

document.getElementById("delete-file-btn").onclick = () => {
  const keys = Object.keys(workspaceFiles);
  if (keys.length <= 1) return alert("Cannot delete the last remaining file.");
  if (!confirm(`Delete ${activeFile}?`)) return;
  delete workspaceFiles[activeFile];
  const nextFile = Object.keys(workspaceFiles)[0];
  openFile(nextFile, false);
  renderExplorerAndTabs(true);
};

document.getElementById("toggle-sidebar-btn").onclick = () =>
  document.getElementById("explorer-sidebar").classList.toggle("hidden");

document.getElementById("toggle-panel-btn").onclick = () =>
  document.getElementById("bottom-panel").classList.toggle("hidden");

document.getElementById("close-panel-btn").onclick = () =>
  document.getElementById("bottom-panel").classList.add("hidden");

document.getElementById("toggle-ai-btn").onclick = () =>
  document.getElementById("ai-sidebar").classList.toggle("hidden");

document.getElementById("close-ai-btn").onclick = () =>
  document.getElementById("ai-sidebar").classList.add("hidden");

const termInput = document.getElementById("terminal-input");
const termOutput = document.getElementById("terminal-output");

function appendTerm(text, isMuted = false) {
  const div = document.createElement("div");
  div.className = isMuted ? "term-muted" : "";
  div.textContent = text;
  termOutput.appendChild(div);
  document.getElementById("terminal-body").scrollTop = 99999;
}

termInput.addEventListener("keydown", async (e) => {
  if (e.key !== "Enter") return;
  const cmd = termInput.value.trim();
  termInput.value = "";
  if (!cmd) return;

  appendTerm(`$ ${cmd}`);
  if (cmd === "help") {
    appendTerm("Commands: ls, clear, sync, run, whoami", true);
  } else if (cmd === "ls") {
    appendTerm(Object.keys(workspaceFiles).join("   "));
  } else if (cmd === "clear") {
    termOutput.innerHTML = "";
  } else if (cmd === "whoami") {
    appendTerm(`fluix-user (${currentSyncCode})`);
  } else if (cmd === "sync") {
    const status = await FluixCloud.saveProject(currentSyncCode, workspaceFiles);
    appendTerm(`✔ ${status} | Code: ${currentSyncCode}`, true);
  } else if (cmd === "run" && activeFile.endsWith(".js")) {
    try {
      const result = eval(workspaceFiles[activeFile]);
      appendTerm(result !== undefined ? String(result) : "Executed JS successfully.");
    } catch (err) {
      appendTerm(`Error: ${err.message}`);
    }
  } else {
    appendTerm(`bash: ${cmd}: command not found`, true);
  }
});

document.getElementById("clear-terminal-btn").onclick = () => (termOutput.innerHTML = "");

const cloudModal = document.getElementById("cloud-modal");

async function triggerSyncAndOpenModal() {
  if (editor) workspaceFiles[activeFile] = editor.getValue();
  const status = await FluixCloud.saveProject(currentSyncCode, workspaceFiles);
  document.getElementById("cloud-status-text").innerHTML = `<i class="codicon codicon-cloud"></i> ${status}`;
  cloudModal.classList.remove("hidden");
}

document.getElementById("cloud-sync-btn").onclick = triggerSyncAndOpenModal;
document.getElementById("open-cloud-modal-btn").onclick = triggerSyncAndOpenModal;
document.getElementById("close-modal-btn").onclick = () => cloudModal.classList.add("hidden");

document.getElementById("copy-code-btn").onclick = () => {
  navigator.clipboard.writeText(currentSyncCode);
  alert(`Copied ${currentSyncCode}!`);
};

document.getElementById("modal-load-btn").onclick = () => {
  const code = document.getElementById("modal-load-input").value.trim().toUpperCase();
  if (!code) return;
  window.location.href = `ide.html?code=${encodeURIComponent(code)}`;
};

const aiMessages = document.getElementById("ai-messages");
const aiPrompt = document.getElementById("ai-prompt");

function addChatBubble(text, role) {
  const welcome = aiMessages.querySelector(".ai-welcome");
  if (welcome) welcome.remove();
  const bubble = document.createElement("div");
  bubble.className = `chat-bubble ${role}`;
  bubble.textContent = text;
  aiMessages.appendChild(bubble);
  aiMessages.scrollTop = aiMessages.scrollHeight;
}

async function handleAISend() {
  const promptText = aiPrompt.value.trim();
  if (!promptText) return;
  aiPrompt.value = "";
  addChatBubble(promptText, "user");

  const currentCode = editor ? editor.getValue() : "";
  setTimeout(() => {
    addChatBubble(
      `[Fluix AI Ready]\nI see you're editing "${activeFile}" (${currentCode.split("\n").length} lines).\n\nConnect your AI API endpoint in ide.js to enable live code generation for: "${promptText}"`,
      "bot"
    );
  }, 400);
}

document.getElementById("ai-send-btn").onclick = handleAISend;
aiPrompt.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    handleAISend();
  }
});

document.getElementById("clear-chat-btn").onclick = () => {
  aiMessages.innerHTML = `
    <div class="ai-welcome">
      <i class="codicon codicon-sparkle ai-hero-icon"></i>
      <h3>Build with Agent</h3>
      <p>Ask Fluix AI to write code, fix bugs, or explain your current file.</p>
    </div>`;
};