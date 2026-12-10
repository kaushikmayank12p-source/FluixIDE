const AI_PROXY_URL = "https://fluix-ai-proxy.kaushikmayank.workers.dev";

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
let dirtyFiles = new Set();
let gitCommits = [];
let gitStaged = new Set();
let activeSidebarTab = "explorer";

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
    sh: "shell",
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

function getVisibleFiles() {
  return Object.keys(workspaceFiles).filter((f) => !f.endsWith("/.keep"));
}

function buildNavItems() {
  return getVisibleFiles().map((filename) => {
    const meta = getFileNavMeta(filename);
    return { label: filename, icon: meta.icon, fx: meta.fx };
  });
}

function renderSCM() {
  const countEl = document.getElementById("scm-changes-count");
  const changesList = document.getElementById("scm-changes-list");
  const historyList = document.getElementById("scm-history-list");
  if (!changesList || !historyList) return;

  const changed = Array.from(dirtyFiles).filter((f) => workspaceFiles[f] !== undefined);
  countEl.textContent = String(changed.length);
  changesList.innerHTML = "";

  if (changed.length === 0) {
    changesList.innerHTML = `<li class="file-item" style="cursor:default;"><span>No uncommitted changes</span></li>`;
  } else {
    changed.forEach((filename) => {
      const li = document.createElement("li");
      li.className = "file-item";
      li.innerHTML = `<i class="codicon codicon-diff-modified"></i> <span>${filename}</span>`;
      li.onclick = () => openFile(filename);
      changesList.appendChild(li);
    });
  }

  historyList.innerHTML = "";
  if (gitCommits.length === 0) {
    historyList.innerHTML = `<li class="file-item" style="cursor:default;"><span>No commits yet</span></li>`;
  } else {
    gitCommits.forEach((c) => {
      const li = document.createElement("li");
      li.className = "scm-commit-item";
      li.innerHTML = `<strong>${c.msg}</strong><span class="scm-commit-meta">${c.hash} • ${c.time}</span>`;
      historyList.appendChild(li);
    });
  }
}

function renderExplorerAndTabs(rebuildNavbar = true) {
  const fileList = document.getElementById("file-list");
  fileList.innerHTML = "";

  const filenames = getVisibleFiles();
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

  renderSCM();
}

function openFile(filename, syncNavbar = true) {
  if (!Object.prototype.hasOwnProperty.call(workspaceFiles, filename)) return;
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
    const idx = getVisibleFiles().indexOf(filename);
    if (idx !== -1) fileLiquidNav.setActive(idx, true);
  }
}

require.config({ paths: { vs: "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.58.0/min/vs" } });

require(["vs/editor/editor.main"], async function () {
  const loaded = await FluixCloud.loadProject(currentSyncCode);
  if (loaded) {
    workspaceFiles = loaded;
    activeFile = getVisibleFiles()[0] || "index.html";
  }

  document.getElementById("sync-code-display").textContent = currentSyncCode;
  document.getElementById("modal-sync-code").textContent = currentSyncCode;
  document.getElementById("workspace-title").textContent = `FluixIDE [Codespaces: ${currentSyncCode}]`;
  updatePromptPath();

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
    dirtyFiles.add(activeFile);
    renderSCM();
  });

  renderExplorerAndTabs(true);
});

const explorerSidebar = document.getElementById("explorer-sidebar");
const scmSidebar = document.getElementById("scm-sidebar");
const navExplorerBtn = document.getElementById("nav-explorer-btn");
const navScmBtn = document.getElementById("nav-scm-btn");

function switchSidebar(tab) {
  if (tab === "explorer") {
    if (activeSidebarTab === "explorer" && !explorerSidebar.classList.contains("hidden")) {
      explorerSidebar.classList.add("hidden");
      navExplorerBtn.classList.remove("active");
      return;
    }
    activeSidebarTab = "explorer";
    explorerSidebar.classList.remove("hidden");
    scmSidebar.classList.add("hidden");
    navExplorerBtn.classList.add("active");
    navScmBtn.classList.remove("active");
  } else if (tab === "scm") {
    if (activeSidebarTab === "scm" && !scmSidebar.classList.contains("hidden")) {
      scmSidebar.classList.add("hidden");
      navScmBtn.classList.remove("active");
      return;
    }
    activeSidebarTab = "scm";
    scmSidebar.classList.remove("hidden");
    explorerSidebar.classList.add("hidden");
    navScmBtn.classList.add("active");
    navExplorerBtn.classList.remove("active");
    renderSCM();
  }
}

navExplorerBtn.onclick = () => switchSidebar("explorer");
navScmBtn.onclick = () => switchSidebar("scm");

document.getElementById("toggle-sidebar-btn").onclick = () => {
  const currentSidebar = activeSidebarTab === "scm" ? scmSidebar : explorerSidebar;
  currentSidebar.classList.toggle("hidden");
};

async function commitAndSyncChanges(customMessage) {
  if (editor && workspaceFiles[activeFile] !== undefined) {
    workspaceFiles[activeFile] = editor.getValue();
  }
  const inputEl = document.getElementById("scm-commit-input");
  const msg = customMessage || (inputEl ? inputEl.value.trim() : "") || "Update workspace";
  const hash = Math.random().toString(16).slice(2, 9);
  const time = new Date().toLocaleTimeString();

  gitCommits.unshift({ hash, msg, time });
  dirtyFiles.clear();
  gitStaged.clear();
  if (inputEl && !customMessage) inputEl.value = "";

  const status = await FluixCloud.saveProject(currentSyncCode, workspaceFiles);
  document.getElementById("cloud-status-text").innerHTML = `<i class="codicon codicon-cloud"></i> ${status}`;
  logOutput(`Committed [${hash}] "${msg}" & synced (${currentSyncCode}).`);
  renderSCM();
  return { hash, msg, status };
}

document.getElementById("scm-commit-btn").onclick = async () => {
  const { hash, msg, status } = await commitAndSyncChanges();
  appendTerm(`✔ [main ${hash}] ${msg} (${status})`, "success");
};

document.getElementById("scm-commit-input").addEventListener("keydown", async (e) => {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey || !e.shiftKey)) {
    e.preventDefault();
    const { hash, msg, status } = await commitAndSyncChanges();
    appendTerm(`✔ [main ${hash}] ${msg} (${status})`, "success");
  }
});

document.getElementById("scm-refresh-btn").onclick = () => renderSCM();

document.getElementById("new-file-btn").onclick = () => {
  const name = prompt("Enter new file name (e.g. app.js or src/utils.js):");
  if (!name) return;
  const cleanName = name.replace(/^\/+/, "");
  if (workspaceFiles[cleanName] !== undefined) return alert("File already exists.");
  workspaceFiles[cleanName] = "";
  dirtyFiles.add(cleanName);
  openFile(cleanName, false);
  renderExplorerAndTabs(true);
};

document.getElementById("delete-file-btn").onclick = () => {
  const keys = getVisibleFiles();
  if (keys.length <= 1) return alert("Cannot delete the last remaining file.");
  if (!confirm(`Delete ${activeFile}?`)) return;
  dirtyFiles.delete(activeFile);
  delete workspaceFiles[activeFile];
  const nextFile = getVisibleFiles()[0];
  openFile(nextFile, false);
  renderExplorerAndTabs(true);
};

document.getElementById("toggle-panel-btn").onclick = () =>
  document.getElementById("bottom-panel").classList.toggle("hidden");

document.getElementById("close-panel-btn").onclick = () =>
  document.getElementById("bottom-panel").classList.add("hidden");

document.getElementById("toggle-ai-btn").onclick = () =>
  document.getElementById("ai-sidebar").classList.toggle("hidden");

document.getElementById("close-ai-btn").onclick = () =>
  document.getElementById("ai-sidebar").classList.add("hidden");

const terminalBody = document.getElementById("terminal-body");
const termInput = document.getElementById("terminal-input");
const termOutput = document.getElementById("terminal-output");
const termPathEl = document.getElementById("term-path") || document.querySelector(".term-path");

let currentDir = "";
let commandHistory = [];
let historyIndex = -1;
let historyDraft = "";
let previousDir = "";
const shellEnvironment = {};
let outputLogs = ["[FluixIDE] Workspace initialized."];
let livePreviewUrl = null;

function logOutput(msg) {
  outputLogs.push(`[${new Date().toLocaleTimeString()}] ${msg}`);
}

function updatePromptPath() {
  const rootPath = `/workspaces/${currentSyncCode}`;
  const displayPath = currentDir ? `${rootPath}/${currentDir}` : rootPath;
  if (termPathEl) termPathEl.textContent = `➜ ${displayPath} (main) $`;
}

updatePromptPath();

function resolvePath(target) {
  const rootPath = `/workspaces/${currentSyncCode}`;
  if (!target || target === ".") return currentDir;
  if (target === "/" || target === "~" || target === rootPath) return "";
  const baseParts = currentDir ? currentDir.split("/") : [];
  const raw = target.startsWith(`${rootPath}/`)
    ? target.slice(rootPath.length + 1)
    : target.replace(/^\/+/, "");
  const parts = target.startsWith("/") ? [] : baseParts;

  for (const part of raw.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  return parts.join("/");
}

function appendTerm(text, type = "default") {
  const div = document.createElement("div");
  div.className = `term-line term-${type}`;
  div.textContent = text;
  termOutput.appendChild(div);
  terminalBody.scrollTop = terminalBody.scrollHeight;
}

function appendTermHTML(html) {
  const div = document.createElement("div");
  div.className = "term-line";
  div.innerHTML = html;
  termOutput.appendChild(div);
  terminalBody.scrollTop = terminalBody.scrollHeight;
}

function parseArgs(str) {
  const tokens = [];
  let current = "";
  let quote = null;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (quote) {
      if (ch === quote) quote = null;
      else current += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current) {
        tokens.push(current);
        current = "";
      }
    } else {
      current += ch;
    }
  }
  if (current) tokens.push(current);
  return tokens;
}

function getCompletionCandidates(fragment) {
  const slashIndex = fragment.lastIndexOf("/");
  const partialDir = slashIndex === -1 ? "" : fragment.slice(0, slashIndex + 1);
  const partialName = slashIndex === -1 ? fragment : fragment.slice(slashIndex + 1);
  const dirPath = partialDir ? resolvePath(partialDir) : currentDir;
  const prefix = dirPath ? `${dirPath}/` : "";
  const candidates = new Map();

  Object.keys(workspaceFiles).forEach((fullPath) => {
    if (!fullPath.startsWith(prefix)) return;
    const rest = fullPath.slice(prefix.length);
    if (!rest) return;
    const slash = rest.indexOf("/");
    const name = slash === -1 ? rest : `${rest.slice(0, slash)}/`;
    if (name.startsWith(partialName)) candidates.set(partialDir + name, slash !== -1);
  });

  return Array.from(candidates.entries()).map(([value, isDir]) => ({ value, isDir }));
}

function commonPrefix(values) {
  if (!values.length) return "";
  let prefix = values[0];
  for (const value of values.slice(1)) {
    while (!value.startsWith(prefix)) prefix = prefix.slice(0, -1);
  }
  return prefix;
}

function buildLivePreview(entryHtml = "index.html") {
  if (editor && workspaceFiles[activeFile] !== undefined) {
    workspaceFiles[activeFile] = editor.getValue();
  }
  const htmlFile = workspaceFiles[entryHtml] !== undefined ? entryHtml : getVisibleFiles().find((f) => f.endsWith(".html"));
  if (!htmlFile) return null;

  let html = workspaceFiles[htmlFile];
  html = html.replace(/<link[^>]+href=["']([^"']+\.css)["'][^>]*>/gi, (match, href) => {
    const clean = href.replace(/^\.?\//, "");
    return workspaceFiles[clean] !== undefined ? `<style>\n${workspaceFiles[clean]}\n</style>` : match;
  });
  html = html.replace(/<script[^>]+src=["']([^"']+\.js)["'][^>]*><\/script>/gi, (match, src) => {
    const clean = src.replace(/^\.?\//, "");
    return workspaceFiles[clean] !== undefined ? `<script>\n${workspaceFiles[clean]}\n<\/script>` : match;
  });

  if (livePreviewUrl) URL.revokeObjectURL(livePreviewUrl);
  const blob = new Blob([html], { type: "text/html" });
  livePreviewUrl = URL.createObjectURL(blob);
  return livePreviewUrl;
}

function executeJSFile(filename) {
  if (editor && workspaceFiles[activeFile] !== undefined) {
    workspaceFiles[activeFile] = editor.getValue();
  }
  const code = workspaceFiles[filename];
  if (code === undefined) {
    appendTerm(`node: cannot open '${filename}': No such file`, "error");
    return;
  }

  const formatVal = (v) => {
    if (typeof v === "object" && v !== null) {
      try {
        return JSON.stringify(v);
      } catch {
        return String(v);
      }
    }
    return String(v);
  };

  const sandboxConsole = {
    log: (...args) => appendTerm(args.map(formatVal).join(" ")),
    info: (...args) => appendTerm(args.map(formatVal).join(" "), "info"),
    warn: (...args) => appendTerm(args.map(formatVal).join(" "), "warn"),
    error: (...args) => appendTerm(args.map(formatVal).join(" "), "error"),
    clear: () => (termOutput.innerHTML = ""),
  };

  try {
    const fn = new Function("console", code);
    const result = fn(sandboxConsole);
    if (result !== undefined) appendTerm(formatVal(result), "muted");
  } catch (err) {
    appendTerm(`${err.name}: ${err.message}`, "error");
  }
}

async function runTerminalCommand(rawLine) {
  const rootPath = `/workspaces/${currentSyncCode}`;
  const promptPrefix = currentDir ? `${rootPath}/${currentDir}` : rootPath;
  appendTermHTML(
    `<span class="term-prompt">@user <span class="term-path">➜ ${promptPrefix} (main) $</span></span> ${rawLine
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")}`
  );

  const redirectMatch = rawLine.match(/^echo\s+(.+?)\s*(>>?)\s*(\S+)$/);
  if (redirectMatch) {
    let text = redirectMatch[1].trim();
    if ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'"))) {
      text = text.slice(1, -1);
    }
    const mode = redirectMatch[2];
    const targetPath = resolvePath(redirectMatch[3]);
    if (!targetPath) return appendTerm("bash: invalid file target", "error");

    if (mode === ">>" && workspaceFiles[targetPath] !== undefined) {
      workspaceFiles[targetPath] += (workspaceFiles[targetPath].endsWith("\n") ? "" : "\n") + text + "\n";
    } else {
      workspaceFiles[targetPath] = text + "\n";
    }
    dirtyFiles.add(targetPath);
    if (activeFile === targetPath && editor) editor.setValue(workspaceFiles[targetPath]);
    renderExplorerAndTabs(true);
    return;
  }

  const args = parseArgs(rawLine);
  const cmd = args[0];
  if (!cmd) return;

  switch (cmd) {
    case "help":
      appendTerm("File & Dir:   ls [-la], pwd, cd <dir>, mkdir <dir>, touch <file>, cat <file>, rm <file>, mv <src> <dst>, cp <src> <dst>", "info");
      appendTerm("Search/Text:  echo <text> [> file], grep <word> [file], wc <file>, head/tail <file>, open <file>", "info");
      appendTerm("Run & Build:  node <file.js>, run [file.js], preview [file.html]", "info");
      appendTerm("Shell:        history, env, export KEY=VALUE, rmdir <dir>, tree [dir], exit", "info");
      appendTerm("Cloud & Git:  sync, load <CODE>, git <status|add|commit|push|log>, ai <prompt>, clear, whoami, date", "info");
      break;

    case "clear":
      termOutput.innerHTML = "";
      break;

    case "pwd":
      appendTerm(promptPrefix);
      break;

    case "whoami":
      appendTerm(`fluix-dev (${currentSyncCode})`);
      break;

    case "date":
      appendTerm(new Date().toString());
      break;

    case "ls": {
      const longMode = args.includes("-l") || args.includes("-la") || args.includes("-al");
      const targetArg = args.slice(1).find((a) => !a.startsWith("-"));
      const dirPath = targetArg ? resolvePath(targetArg) : currentDir;
      const prefix = dirPath ? dirPath + "/" : "";

      const entries = new Map();
      Object.keys(workspaceFiles).forEach((fullPath) => {
        if (!fullPath.startsWith(prefix)) return;
        const rest = fullPath.slice(prefix.length);
        if (!rest) return;
        const slashIdx = rest.indexOf("/");
        if (slashIdx === -1) {
          if (rest !== ".keep") entries.set(rest, { type: "file", size: workspaceFiles[fullPath].length });
        } else {
          const folderName = rest.slice(0, slashIdx) + "/";
          entries.set(folderName, { type: "dir", size: 4096 });
        }
      });

      if (entries.size === 0) {
        if (targetArg && workspaceFiles[dirPath] !== undefined) {
          appendTerm(dirPath);
        } else if (targetArg) {
          appendTerm(`ls: cannot access '${targetArg}': No such file or directory`, "error");
        }
        break;
      }

      if (longMode) {
        appendTerm(`total ${entries.size}`, "muted");
        entries.forEach((meta, name) => {
          const perms = meta.type === "dir" ? "drwxr-xr-x" : "-rw-r--r--";
          const sizeStr = String(meta.size).padStart(6, " ");
          appendTerm(`${perms}  1 fluix dev ${sizeStr}  ${name}`, meta.type === "dir" ? "info" : "default");
        });
      } else {
        appendTerm(Array.from(entries.keys()).join("   "));
      }
      break;
    }

    case "cd": {
      const target = args[1] || "";
      if (target === "-") {
        if (!previousDir) return appendTerm("bash: cd: OLDPWD not set", "error");
        args[1] = previousDir;
      }
      if (target === "~") args[1] = "";
      const requested = args[1] || "";
      const oldDir = currentDir;
      const nextDir = resolvePath(requested);
      if (!nextDir) {
        previousDir = oldDir;
        currentDir = "";
        updatePromptPath();
        break;
      }
      const hasDir = Object.keys(workspaceFiles).some((f) => f.startsWith(nextDir + "/"));
      if (!hasDir) {
        appendTerm(`bash: cd: ${args[1]}: No such directory`, "error");
      } else {
        previousDir = oldDir;
        currentDir = nextDir;
        updatePromptPath();
      }
      break;
    }

    case "mkdir": {
      if (!args[1]) return appendTerm("mkdir: missing operand", "error");
      const dirPath = resolvePath(args[1]);
      workspaceFiles[`${dirPath}/.keep`] = "";
      appendTerm(`Created directory ${dirPath}/`, "muted");
      break;
    }

    case "rmdir": {
      if (!args[1]) return appendTerm("rmdir: missing operand", "error");
      const dirPath = resolvePath(args[1]);
      const prefix = dirPath ? `${dirPath}/` : "";
      const matching = prefix ? Object.keys(workspaceFiles).filter((f) => f.startsWith(prefix)) : [];
      if (!matching.length) return appendTerm(`rmdir: failed to remove '${args[1]}': No such directory`, "error");
      if (matching.some((f) => f !== `${dirPath}/.keep`)) {
        return appendTerm(`rmdir: failed to remove '${args[1]}': Directory not empty`, "error");
      }
      delete workspaceFiles[`${dirPath}/.keep`];
      appendTerm(`Removed directory ${dirPath}/`, "muted");
      break;
    }

    case "tree": {
      const dirPath = args[1] ? resolvePath(args[1]) : currentDir;
      const prefix = dirPath ? `${dirPath}/` : "";
      const matches = getVisibleFiles().filter((f) => f.startsWith(prefix));
      if (!matches.length) return appendTerm(dirPath ? `tree: '${args[1]}': No such directory` : "", "muted");
      appendTerm(dirPath || ".");
      matches.forEach((file) => appendTerm(`└── ${file.slice(prefix.length)}`));
      break;
    }

    case "touch": {
      if (!args[1]) return appendTerm("touch: missing file operand", "error");
      const filePath = resolvePath(args[1]);
      if (workspaceFiles[filePath] === undefined) workspaceFiles[filePath] = "";
      dirtyFiles.add(filePath);
      openFile(filePath, false);
      renderExplorerAndTabs(true);
      break;
    }

    case "open": {
      if (!args[1]) return appendTerm("open: specify a file name", "error");
      const filePath = resolvePath(args[1]);
      if (workspaceFiles[filePath] === undefined) {
        return appendTerm(`open: '${args[1]}': No such file`, "error");
      }
      openFile(filePath, true);
      appendTerm(`Opened ${filePath} in editor`, "muted");
      break;
    }

    case "cat": {
      if (!args[1]) return appendTerm("cat: missing file operand", "error");
      const filePath = resolvePath(args[1]);
      if (workspaceFiles[filePath] === undefined) {
        return appendTerm(`cat: ${args[1]}: No such file`, "error");
      }
      if (editor && activeFile === filePath) workspaceFiles[filePath] = editor.getValue();
      appendTerm(workspaceFiles[filePath] || "(empty file)");
      break;
    }

    case "head":
    case "tail": {
      if (!args[1]) return appendTerm(`${cmd}: missing file operand`, "error");
      const filePath = resolvePath(args[1]);
      if (workspaceFiles[filePath] === undefined) return appendTerm(`${cmd}: ${args[1]}: No such file`, "error");
      if (editor && activeFile === filePath) workspaceFiles[filePath] = editor.getValue();
      const lines = workspaceFiles[filePath].split("\n");
      appendTerm((cmd === "head" ? lines.slice(0, 10) : lines.slice(-10)).join("\n"));
      break;
    }

    case "rm": {
      const targetArg = args.slice(1).find((a) => !a.startsWith("-"));
      if (!targetArg) return appendTerm("rm: missing operand", "error");
      const targetPath = resolvePath(targetArg);
      const matchingKeys = Object.keys(workspaceFiles).filter(
        (k) => k === targetPath || k.startsWith(targetPath + "/")
      );
      if (matchingKeys.length === 0) {
        return appendTerm(`rm: cannot remove '${targetArg}': No such file or directory`, "error");
      }
      matchingKeys.forEach((k) => {
        delete workspaceFiles[k];
        dirtyFiles.delete(k);
      });
      if (getVisibleFiles().length === 0) workspaceFiles["README.md"] = "# FluixIDE\n";
      if (!workspaceFiles[activeFile]) activeFile = getVisibleFiles()[0];
      openFile(activeFile, false);
      renderExplorerAndTabs(true);
      appendTerm(`Removed ${targetArg}`, "muted");
      break;
    }

    case "mv": {
      if (!args[1] || !args[2]) return appendTerm("mv: missing source or destination", "error");
      const src = resolvePath(args[1]);
      const dst = resolvePath(args[2]);
      if (workspaceFiles[src] === undefined) {
        return appendTerm(`mv: cannot stat '${args[1]}': No such file`, "error");
      }
      workspaceFiles[dst] = workspaceFiles[src];
      delete workspaceFiles[src];
      dirtyFiles.delete(src);
      dirtyFiles.add(dst);
      if (activeFile === src) activeFile = dst;
      openFile(activeFile, false);
      renderExplorerAndTabs(true);
      break;
    }

    case "cp": {
      if (!args[1] || !args[2]) return appendTerm("cp: missing source or destination", "error");
      const src = resolvePath(args[1]);
      const dst = resolvePath(args[2]);
      if (workspaceFiles[src] === undefined) {
        return appendTerm(`cp: cannot stat '${args[1]}': No such file`, "error");
      }
      workspaceFiles[dst] = workspaceFiles[src];
      dirtyFiles.add(dst);
      renderExplorerAndTabs(true);
      break;
    }

    case "grep": {
      const term = args[1];
      if (!term) return appendTerm("grep: missing search pattern", "error");
      const targets = args[2] ? [resolvePath(args[2])] : getVisibleFiles();
      let hits = 0;
      targets.forEach((file) => {
        const content = workspaceFiles[file];
        if (content === undefined) return;
        content.split("\n").forEach((line, idx) => {
          if (line.includes(term)) {
            appendTerm(`${file}:${idx + 1}: ${line}`);
            hits++;
          }
        });
      });
      if (!hits) appendTerm(`No matches found for "${term}"`, "muted");
      break;
    }

    case "wc": {
      if (!args[1]) return appendTerm("wc: missing file operand", "error");
      const file = resolvePath(args[1]);
      const content = workspaceFiles[file];
      if (content === undefined) return appendTerm(`wc: ${args[1]}: No such file`, "error");
      const lines = content.split("\n").length - 1;
      const words = content.trim() ? content.trim().split(/\s+/).length : 0;
      appendTerm(`  ${lines}   ${words}  ${content.length} ${file}`);
      break;
    }

    case "echo":
      appendTerm(args.slice(1).join(" "));
      break;

    case "history":
      commandHistory.forEach((line, index) => appendTerm(`${String(index + 1).padStart(5)}  ${line}`));
      break;

    case "env":
      appendTerm(`PWD=${promptPrefix}`);
      appendTerm(`FLUIX_SYNC_CODE=${currentSyncCode}`);
      Object.entries(shellEnvironment).forEach(([key, value]) => appendTerm(`${key}=${value}`));
      break;

    case "export": {
      if (!args[1]) {
        appendTerm(Object.entries(shellEnvironment).map(([key, value]) => `declare -x ${key}="${value}"`).join("\n"));
        break;
      }
      const assignment = args[1];
      const separator = assignment.indexOf("=");
      if (separator === -1) {
        appendTerm(`export: '${assignment}' is not a valid variable assignment`, "error");
        break;
      }
      shellEnvironment[assignment.slice(0, separator)] = assignment.slice(separator + 1).replace(/^["']|["']$/g, "");
      break;
    }

    case "exit":
      document.getElementById("bottom-panel").classList.add("hidden");
      break;

    case "node":
    case "run": {
      const target = args[1] ? resolvePath(args[1]) : activeFile;
      if (!target.endsWith(".js")) {
        return appendTerm(`Usage: ${cmd} <file.js> (active file is ${activeFile})`, "warn");
      }
      executeJSFile(target);
      break;
    }

    case "preview": {
      const url = buildLivePreview(args[1] ? resolvePath(args[1]) : "index.html");
      if (!url) return appendTerm("No HTML file found to preview.", "error");
      window.open(url, "_blank");
      logOutput("Started live preview on port 3000.");
      appendTerm("✔ Live preview opened in new tab (Port 3000)", "success");
      break;
    }

    case "sync": {
      if (editor && workspaceFiles[activeFile] !== undefined) {
        workspaceFiles[activeFile] = editor.getValue();
      }
      const status = await FluixCloud.saveProject(currentSyncCode, workspaceFiles);
      dirtyFiles.clear();
      renderSCM();
      logOutput(`Workspace synced (${currentSyncCode}).`);
      appendTerm(`✔ ${status} | Special Code: ${currentSyncCode}`, "success");
      break;
    }

    case "load": {
      if (!args[1]) return appendTerm("Usage: load <FLUIX-CODE>", "warn");
      const code = args[1].toUpperCase();
      window.location.href = `ide.html?code=${encodeURIComponent(code)}`;
      break;
    }

    case "git": {
      const sub = args[1];
      if (!sub || sub === "status") {
        appendTerm("On branch main");
        appendTerm(`Modified files (${dirtyFiles.size}): ${Array.from(dirtyFiles).join(", ") || "none"}`, "muted");
      } else if (sub === "init") {
        appendTerm(`Reinitialized existing Git repository in /workspaces/${currentSyncCode}/.git/`, "muted");
      } else if (sub === "add") {
        getVisibleFiles().forEach((f) => gitStaged.add(f));
        appendTerm(`Staged ${gitStaged.size} file(s).`, "muted");
      } else if (sub === "commit") {
        const mIdx = args.indexOf("-m");
        const msg = mIdx !== -1 && args[mIdx + 1] ? args[mIdx + 1] : "Update workspace";
        const { hash, status } = await commitAndSyncChanges(msg);
        appendTerm(`[main ${hash}] ${msg} (${status})`, "success");
      } else if (sub === "push") {
        if (editor) workspaceFiles[activeFile] = editor.getValue();
        const status = await FluixCloud.saveProject(currentSyncCode, workspaceFiles);
        dirtyFiles.clear();
        renderSCM();
        appendTerm(`To cloud://fluix-sync/${currentSyncCode}\n * [new] main -> main (${status})`, "success");
      } else if (sub === "log") {
        if (!gitCommits.length) appendTerm("No commits yet in this session.", "muted");
        else gitCommits.forEach((c) => appendTerm(`${c.hash} (${c.time}) - ${c.msg}`));
      } else {
        appendTerm(`git: '${sub}' is not a supported git command`, "error");
      }
      break;
    }

    case "ai": {
      const prompt = args.slice(1).join(" ");
      if (!prompt) return appendTerm("Usage: ai <your question or task>", "warn");
      appendTerm("Querying Fluix AI...", "muted");
      try {
        const res = await fetch(AI_PROXY_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt,
            filename: activeFile,
            code: editor ? editor.getValue() : workspaceFiles[activeFile],
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "AI request failed");
        appendTerm(data.reply, "info");
      } catch (err) {
        appendTerm(`AI Error: ${err.message}`, "error");
      }
      break;
    }

    default:
      appendTerm(`bash: ${cmd}: command not found (type 'help' for available commands)`, "error");
  }
}

terminalBody.addEventListener("click", () => {
  if (window.getSelection().toString() === "") termInput.focus();
});

termInput.addEventListener("keydown", async (e) => {
  if (e.key === "Enter") {
    const line = termInput.value.trim();
    termInput.value = "";
    if (!line) return;
    commandHistory.push(line);
    historyIndex = commandHistory.length;
    historyDraft = "";
    await runTerminalCommand(line);
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    if (historyIndex < 0 || historyIndex === commandHistory.length) historyDraft = termInput.value;
    if (historyIndex < 0) historyIndex = commandHistory.length;
    if (historyIndex > 0) {
      historyIndex--;
      termInput.value = commandHistory[historyIndex];
    }
  } else if (e.key === "ArrowDown") {
    e.preventDefault();
    if (historyIndex < commandHistory.length - 1) {
      historyIndex++;
      termInput.value = commandHistory[historyIndex];
    } else {
      historyIndex = commandHistory.length;
      termInput.value = historyDraft;
    }
  } else if (e.key === "Tab") {
    e.preventDefault();
    const val = termInput.value;
    const parts = val.split(/\s+/);
    const last = parts[parts.length - 1];
    const commands = ["help", "ls", "cd", "pwd", "mkdir", "rmdir", "touch", "cat", "head", "tail", "rm", "mv", "cp", "grep", "wc", "open", "node", "run", "preview", "sync", "load", "git", "ai", "clear", "history", "env", "export", "tree", "exit"];
    const candidates = parts.length === 1
      ? [...commands, ...getVisibleFiles()].filter((item) => item.startsWith(last)).map((value) => ({ value, isDir: false }))
      : getCompletionCandidates(last);
    if (candidates.length === 1) {
      parts[parts.length - 1] = candidates[0].value;
      termInput.value = parts.join(" ");
    } else if (candidates.length > 1) {
      const completion = commonPrefix(candidates.map((item) => item.value));
      if (completion && completion.length > last.length) {
        parts[parts.length - 1] = completion;
        termInput.value = parts.join(" ");
      } else {
        appendTerm(candidates.map((item) => item.value).join("  "), "muted");
      }
    }
  } else if (e.ctrlKey && e.key.toLowerCase() === "l") {
    e.preventDefault();
    termOutput.innerHTML = "";
  } else if (e.ctrlKey && e.key.toLowerCase() === "c") {
    e.preventDefault();
    appendTerm(`$ ${termInput.value}^C`, "muted");
    termInput.value = "";
  } else if (e.ctrlKey && e.key.toLowerCase() === "d") {
    e.preventDefault();
    if (!termInput.value) document.getElementById("bottom-panel").classList.add("hidden");
  } else if (e.ctrlKey && e.key.toLowerCase() === "a") {
    e.preventDefault();
    termInput.setSelectionRange(0, 0);
  } else if (e.ctrlKey && e.key.toLowerCase() === "e") {
    e.preventDefault();
    termInput.setSelectionRange(termInput.value.length, termInput.value.length);
  } else if (e.ctrlKey && e.key.toLowerCase() === "u") {
    e.preventDefault();
    termInput.value = "";
  } else if (e.ctrlKey && e.key.toLowerCase() === "k") {
    e.preventDefault();
    const cursor = termInput.selectionStart ?? termInput.value.length;
    termInput.value = termInput.value.slice(0, cursor);
  } else if (e.ctrlKey && e.key.toLowerCase() === "w") {
    e.preventDefault();
    const cursor = termInput.selectionStart ?? termInput.value.length;
    const before = termInput.value.slice(0, cursor);
    const after = termInput.value.slice(cursor);
    const erased = before.replace(/\s*\S+\s*$/, "");
    termInput.value = erased + after;
    termInput.setSelectionRange(erased.length, erased.length);
  } else if (e.ctrlKey && e.key.toLowerCase() === "r") {
    e.preventDefault();
    const fragment = termInput.value;
    const match = [...commandHistory].reverse().find((line) => line.includes(fragment));
    if (match) termInput.value = match;
    else appendTerm(`reverse-i-search: no match for '${fragment}'`, "muted");
  }
});

document.getElementById("clear-terminal-btn").onclick = () => (termOutput.innerHTML = "");

const auxPanelView = document.createElement("div");
auxPanelView.className = "aux-panel-view hidden";
terminalBody.parentElement.appendChild(auxPanelView);

document.querySelectorAll(".panel-tab").forEach((tabBtn) => {
  tabBtn.addEventListener("click", () => {
    document.querySelectorAll(".panel-tab").forEach((b) => b.classList.remove("active"));
    tabBtn.classList.add("active");
    const target = tabBtn.dataset.tab;

    if (target === "terminal") {
      auxPanelView.classList.add("hidden");
      terminalBody.classList.remove("hidden");
      termInput.focus();
    } else {
      terminalBody.classList.add("hidden");
      auxPanelView.classList.remove("hidden");
      if (target === "problems") {
        auxPanelView.innerHTML = `<div class="term-muted">No problems have been detected in the workspace.</div>`;
      } else if (target === "output") {
        auxPanelView.innerHTML = outputLogs.map((l) => `<div class="term-line">${l}</div>`).join("");
      } else if (target === "debug") {
        auxPanelView.innerHTML = `<div class="term-muted">Debug Console ready. Run <b>node &lt;file.js&gt;</b> in Terminal to inspect logs.</div>`;
      } else if (target === "ports") {
        auxPanelView.innerHTML = `
          <div class="ports-row">
            <span><strong>Port 3000</strong> (Live Web Preview)</span>
            <button class="btn-secondary" id="launch-port-preview">Open Preview</button>
          </div>`;
        document.getElementById("launch-port-preview").onclick = () => {
          const url = buildLivePreview("index.html");
          if (url) window.open(url, "_blank");
        };
      }
    }
  });
});

const cloudModal = document.getElementById("cloud-modal");

async function triggerSyncAndOpenModal() {
  if (editor) workspaceFiles[activeFile] = editor.getValue();
  const status = await FluixCloud.saveProject(currentSyncCode, workspaceFiles);
  dirtyFiles.clear();
  renderSCM();
  logOutput(`Cloud sync triggered: ${status} (${currentSyncCode})`);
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
  return bubble;
}

async function handleAISend() {
  const promptText = aiPrompt.value.trim();
  if (!promptText) return;
  aiPrompt.value = "";
  addChatBubble(promptText, "user");

  const thinkingBubble = addChatBubble("Thinking...", "bot");
  const currentCode = editor ? editor.getValue() : "";

  try {
    const res = await fetch(AI_PROXY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: promptText,
        filename: activeFile,
        code: currentCode,
      }),
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Request failed");
    thinkingBubble.textContent = data.reply;
  } catch (err) {
    thinkingBubble.textContent = `Error: ${err.message}`;
  }
  aiMessages.scrollTop = aiMessages.scrollHeight;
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