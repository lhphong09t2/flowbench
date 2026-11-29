(function () {
  "use strict";
  const LESSONS = window.FLOWBENCH_LESSONS || {};
  const LESSON_KEY_RE = /^(?:0?[1-9]|1[0-9]|20)$/;
  const params = new URLSearchParams(window.location.search);
  if (params.get("aspect") === "9x16") {
    document.body.classList.add("portrait-9x16");
  }

  const pickerEl = document.getElementById("lesson-picker");
  const stageTabsEl = document.getElementById("stage-tabs");
  const editorEl = document.getElementById("code-editor");
  const highlightEl = document.getElementById("code-highlight");
  const gutterEl = document.getElementById("line-gutter");
  const activeLineEl = document.getElementById("active-line-bar");

  const PY_KEYWORDS = new Set([
    "False", "None", "True", "and", "as", "assert", "async", "await", "break",
    "class", "continue", "def", "del", "elif", "else", "except", "finally",
    "for", "from", "global", "if", "import", "in", "is", "lambda", "nonlocal",
    "not", "or", "pass", "raise", "return", "try", "while", "with", "yield",
  ]);
  const PY_BUILTINS = new Set([
    "print", "input", "int", "float", "str", "bool", "len", "range", "type",
    "list", "dict", "set", "tuple", "round", "sum", "min", "max", "abs",
    "enumerate", "zip", "sorted", "open",
  ]);
  const PY_TOKEN_RE = /#[^\n]*|[fFrRbBuU]{0,2}(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\b(?:0[xXbBoO][0-9a-fA-F_]+|\d+(?:_\d+)*(?:\.\d+(?:_\d+)*)?)\b|\b[A-Za-z_][A-Za-z0-9_]*\b|[=+\-*/%<>!&|^~]+/g;

  function renderSyntaxHighlight(src) {
    if (!highlightEl || typeof document.createElement !== "function") return;
    highlightEl.textContent = "";
    const text = String(src || "");
    const frag = typeof document.createDocumentFragment === "function" ? document.createDocumentFragment() : highlightEl;
    let cursor = 0;
    PY_TOKEN_RE.lastIndex = 0;
    let m;
    while ((m = PY_TOKEN_RE.exec(text)) !== null) {
      if (m.index > cursor) {
        frag.appendChild(document.createTextNode(text.slice(cursor, m.index)));
      }
      const tok = m[0];
      let cls = "";
      if (tok[0] === "#") {
        cls = "tok-com";
      } else if (/^[fFrRbBuU]{0,2}["']/.test(tok)) {
        cls = "tok-str";
      } else if (/^\d/.test(tok)) {
        cls = "tok-num";
      } else if (PY_KEYWORDS.has(tok)) {
        cls = "tok-kw";
      } else if (PY_BUILTINS.has(tok)) {
        cls = "tok-bi";
      } else if (/^[=+\-*/%<>!&|^~]+$/.test(tok)) {
        cls = "tok-op";
      }
      if (cls) {
        const span = document.createElement("span");
        span.className = cls;
        span.textContent = tok;
        frag.appendChild(span);
      } else {
        frag.appendChild(document.createTextNode(tok));
      }
      cursor = m.index + tok.length;
    }
    if (cursor < text.length) {
      frag.appendChild(document.createTextNode(text.slice(cursor)));
    }
    if (text.endsWith("\n")) {
      frag.appendChild(document.createTextNode(" "));
    }
    if (frag !== highlightEl) {
      highlightEl.appendChild(frag);
    }
  }
  const stdinEl = document.getElementById("stdin-box");
  const outputEl = document.getElementById("output-console");
  const timingEl = document.getElementById("exec-timing");
  const statusEl = document.getElementById("runtime-status");
  const filenameEl = document.getElementById("editor-filename");
  const guideEl = document.getElementById("lesson-guide");
  const runBtn = document.getElementById("run-btn");
  const stopBtn = document.getElementById("stop-btn");
  const resetBtn = document.getElementById("reset-btn");
  const docsBtn = document.getElementById("toggle-docs-btn");
  const docsDrawer = document.getElementById("docs-drawer");
  const docsRefListEl = document.getElementById("docs-ref-list");
  const sampleTitleEl = document.getElementById("sample-data-title");
  const sampleCaptionEl = document.getElementById("sample-data-caption");
  const samplePreviewEl = document.getElementById("sample-data-preview");
  const copySampleBtn = document.getElementById("copy-sample-stdin-btn");
  const vscodeBtn = document.getElementById("toggle-vscode-btn");
  const vscodeDrawer = document.getElementById("vscode-drawer");

  const CODE_DOC_RULES = [
    { re: /\binput\s*\(/, sig: "input(prompt) -> str", note: "Always returns text — wrap in int() or float() for math." },
    { re: /\btype\s*\(/, sig: "type(obj) -> class badge", note: "Returns the runtime class of any value." },
    { re: /\bmatch\b|\bcase\b/, sig: "match subject: / case pattern:", note: "Structural pattern matching with '_' wildcard fallback." },
    { re: /\benumerate\s*\(/, sig: "enumerate(iterable, start=1)", note: "Pairs 1-based counter index with each item cleanly." },
    { re: /\brange\s*\(/, sig: "range(start, stop, step)", note: "Generates integer steps up to (excluding) stop." },
    { re: /\.copy\s*\(|\bsorted\s*\(/, sig: "sorted(seq) & list.copy()", note: "Returns a new ordered list without mutating originals." },
    { re: /\bCounter\b|\bdefaultdict\b/, sig: "Counter(seq) & defaultdict(list)", note: "O(1) frequency counting and automatic bucket grouping." },
    { re: /\blambda\b/, sig: "sorted(items, key=lambda x: ...)", note: "Custom inline sort key without mutating input items." },
    { re: /\bre\.VERBOSE\b|\bre\.sub\b/, sig: "re.compile(pat, re.VERBOSE) & re.sub()", note: "Readable named-group regex extraction and redaction." },
    { re: /\btry\s*:|\bexcept\b/, sig: "try / except / else / finally", note: "Catches narrow errors while isolating normal & cleanup logic." },
    { re: /\bDecimal\b/, sig: "Decimal(str_val).quantize(Decimal('0.01'))", note: "Exact base-10 currency arithmetic with zero binary float drift." },
    { re: /\bfromisoformat\b|\btimedelta\b/, sig: "datetime.fromisoformat() + timedelta()", note: "Timezone-aware ISO timestamp parsing and deadline math." },
    { re: /\bsha256\b/, sig: "hashlib.sha256(data).hexdigest()", note: "Deterministic content fingerprint for duplicate detection." },
    { re: /\bDictReader\b|\bDictWriter\b/, sig: "csv.DictReader(f, skipinitialspace=True)", note: "Parses quoted CSV columns cleanly by header name." },
    { re: /\bjson\.loads\b|\burlencode\b/, sig: "json.loads(raw) & urlencode(params)", note: "Parses nested JSON payloads and encodes safe query strings." },
    { re: /\byield\b|\bnlargest\b/, sig: "yield item & heapq.nlargest(k, seq)", note: "Streams rows lazily in O(1) memory and keeps top-k values." },
    { re: /@dataclass|\bEnum\b/, sig: "@dataclass & field(default_factory=list)", note: "Typed record classes with safe per-instance mutable defaults." },
    { re: /\bunicodedata\.normalize\b/, sig: "unicodedata.normalize('NFKC', text)", note: "Normalizes non-breaking spaces and compatibility glyphs." },
    { re: /\bquantiles\b|\bmedian\b/, sig: "statistics.median() & quantiles(vals, n=4)", note: "Outlier-resistant center and interquartile range metrics." },
    { re: /\bdefaultdict\(int\)|WHERE\s+\w+\s*=\s*\?/, sig: "dict.get(key) & SQL '?' placeholders", note: "O(1) hash-index joins and parameterized query tuples." },
    { re: /\bbisect_right\b|\blru_cache\b/, sig: "bisect.bisect_right() & @lru_cache", note: "O(log N) sorted tier lookup and memoized function calls." }
  ];

  let worker = null;
  let runSeq = 0;
  let currentLessonKey = "01";
  let currentStageIdx = 0;
  let activeSampleStdin = "";
  let copyFlashTimer = null;
  let consoleFlashTimer = null;
  let runPressTimer = null;

  let lastHighlightedSrc = null;

  function syncEditorChrome() {
    if (!editorEl) return;
    const val = String(editorEl.value || "");
    if (val !== lastHighlightedSrc) {
      lastHighlightedSrc = val;
      renderSyntaxHighlight(val);
    }
    const lineCount = Math.max(1, val.split("\n").length);
    if (gutterEl) {
      const nums = [];
      for (let i = 1; i <= lineCount; i += 1) nums.push(String(i));
      gutterEl.textContent = nums.join("\n");
    }
    const selPos = typeof editorEl.selectionStart === "number" ? editorEl.selectionStart : val.length;
    const activeIdx = Math.max(0, val.slice(0, selPos).split("\n").length - 1);
    let lineH = document.body && document.body.classList && document.body.classList.contains("portrait-9x16") ? 28 : 32;
    if (typeof window.getComputedStyle === "function") {
      const parsedLh = parseFloat(window.getComputedStyle(editorEl).lineHeight);
      if (parsedLh > 0) lineH = parsedLh;
    }
    const scrollY = typeof editorEl.scrollTop === "number" ? editorEl.scrollTop : 0;
    const scrollX = typeof editorEl.scrollLeft === "number" ? editorEl.scrollLeft : 0;
    if (highlightEl) {
      highlightEl.scrollTop = scrollY;
      highlightEl.scrollLeft = scrollX;
    }
    if (gutterEl && gutterEl.style) {
      gutterEl.style.transform = "translateY(" + (-scrollY) + "px)";
    }
    if (activeLineEl && activeLineEl.style) {
      activeLineEl.style.transform = "translateY(" + (activeIdx * lineH - scrollY) + "px)";
    }
  }

  function normalizeLessonKey(raw) {
    const s = String(raw || "").trim();
    if (!LESSON_KEY_RE.test(s)) return "01";
    const n = parseInt(s, 10);
    const k = n < 10 ? "0" + n : String(n);
    return Object.prototype.hasOwnProperty.call(LESSONS, k) ? k : "01";
  }

  function spawnWorker() {
    if (worker) {
      try { worker.terminate(); } catch (_e) {}
    }
    statusEl.classList.remove("ready");
    statusEl.textContent = "Initializing Python 3.12...";
    worker = new Worker("./worker.js");
    worker.onmessage = (ev) => {
      const d = ev.data || {};
      if (d.type === "status") {
        statusEl.textContent = String(d.detail || "Python 3.12");
        statusEl.classList.toggle("ready", d.status === "ready");
        return;
      }
      if (d.type === "result") {
        if (Number(d.runId) !== runSeq) return;
        const elapsedStr = String(d.elapsedMs || 0) + " ms";
        const outTxt = String(d.stdout || "");
        const errTxt = String(d.stderr || "");
        if (d.ok) {
          timingEl.classList.remove("is-err");
          timingEl.classList.add("is-ok");
          timingEl.textContent = "\u2713 " + elapsedStr;
          outputEl.classList.remove("has-error");
          outputEl.classList.add("flash-ok");
          if (consoleFlashTimer) clearTimeout(consoleFlashTimer);
          consoleFlashTimer = setTimeout(() => {
            outputEl.classList.remove("flash-ok");
          }, 420);
          outputEl.textContent = outTxt || "(Program finished with zero printed output)";
        } else {
          timingEl.classList.remove("is-ok");
          timingEl.classList.add("is-err");
          timingEl.textContent = "\u2715 " + elapsedStr;
          outputEl.classList.remove("flash-ok");
          outputEl.classList.add("has-error");
          outputEl.textContent = (outTxt ? outTxt + "\n\n" : "") + errTxt;
        }
      }
    };
    worker.onerror = (err) => {
      statusEl.classList.remove("ready");
      statusEl.textContent = "Worker error (click Stop Loop to reset)";
      outputEl.classList.add("has-error");
      outputEl.textContent = "Python worker failed to initialize: " + String(err && err.message ? err.message : "network or runtime error");
    };
    worker.postMessage({ type: "warmup" });
  }

  function deriveDocsEntries(lesson, stage) {
    if (Array.isArray(lesson.docsRef) && lesson.docsRef.length > 0) {
      return lesson.docsRef;
    }
    const src = String((stage && stage.code) || "") + "\n" + String(lesson.exercise || "");
    const matched = CODE_DOC_RULES.filter((r) => r.re.test(src)).slice(0, 4);
    if (matched.length < 3) {
      matched.push({
        sig: "print(f\"{label}: {value}\")",
        note: "Formats readable variables and expressions directly into output."
      });
    }
    return matched;
  }

  function deriveSampleSource(lessonKey, lesson, stage) {
    const explicit = (stage && stage.sampleSource) || lesson.sampleSource;
    const stageStdin = String((stage && stage.stdin) || "");
    if (explicit) {
      const useStdin = stageStdin || String(explicit.stdin || "");
      return {
        title: String(explicit.title || "Raw Sample Input / Receipt"),
        caption: String(explicit.caption || "Click Load into Test Inputs to populate stdin lines."),
        rawDisplay: stageStdin && stageStdin !== String(explicit.stdin || "")
          ? "Stage Test Lines:\n" + stageStdin.trimEnd()
          : String(explicit.rawDisplay || useStdin.trimEnd()),
        stdin: useStdin
      };
    }
    const fallbackStdin = stageStdin || ("sample_lesson_" + lessonKey + "\n100\n");
    return {
      title: "Lesson " + lessonKey + " Sample Input",
      caption: stageStdin
        ? "1 line per input() call for this stage."
        : "Optional stdin lines (load to test interactive input() calls).",
      rawDisplay: fallbackStdin.trimEnd(),
      stdin: fallbackStdin
    };
  }

  function renderDocsDrawer(lessonKey, lesson, stage) {
    if (!docsRefListEl || !sampleTitleEl || !sampleCaptionEl || !samplePreviewEl) return;
    docsRefListEl.textContent = "";
    const docsItems = deriveDocsEntries(lesson, stage);
    docsItems.forEach((entry) => {
      const li = document.createElement("li");
      const codeEl = document.createElement("code");
      codeEl.textContent = entry.sig;
      const sep = document.createTextNode(" — " + entry.note);
      li.append(codeEl, sep);
      docsRefListEl.appendChild(li);
    });
    const sample = deriveSampleSource(lessonKey, lesson, stage);
    activeSampleStdin = sample.stdin;
    sampleTitleEl.textContent = sample.title;
    sampleCaptionEl.textContent = sample.caption;
    samplePreviewEl.textContent = sample.rawDisplay;
    if (copySampleBtn) {
      copySampleBtn.classList.remove("loaded");
      copySampleBtn.textContent = "Load into Test Inputs";
    }
  }

  function renderGuide(lesson) {
    guideEl.textContent = "";
    const b1 = document.createElement("strong");
    b1.textContent = "Mental Model: ";
    const s1 = document.createElement("span");
    s1.textContent = lesson.analogy + "  ";
    const b2 = document.createElement("strong");
    b2.textContent = "Practice Goal: ";
    const s2 = document.createElement("span");
    s2.textContent = lesson.exercise;
    guideEl.append(b1, s1, b2, s2);
  }

  function loadStage(lessonKey, stageIdx) {
    const lesson = LESSONS[lessonKey];
    if (!lesson) return;
    runSeq += 1;
    const stages = lesson.stages || [];
    const idx = Math.max(0, Math.min(stages.length - 1, stageIdx));
    currentLessonKey = lessonKey;
    currentStageIdx = idx;
    const st = stages[idx];
    filenameEl.textContent = "lesson_" + lessonKey + ".py";
    editorEl.value = st.code;
    if (typeof editorEl.scrollTop === "number") editorEl.scrollTop = 0;
    stdinEl.value = st.stdin || "";
    timingEl.classList.remove("is-ok", "is-err");
    timingEl.textContent = "0 ms";
    outputEl.classList.remove("has-error", "flash-ok");
    outputEl.textContent = 'Ready. Click "Run Python" (or press Ctrl+Enter) to execute.';
    syncEditorChrome();

    stageTabsEl.textContent = "";
    stages.forEach((item, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "stage-btn" + (i === idx ? " active" : "");
      b.dataset.stageId = item.id;
      b.textContent = item.label;
      b.addEventListener("click", () => loadStage(lessonKey, i));
      stageTabsEl.appendChild(b);
    });
    renderGuide(lesson);
    renderDocsDrawer(lessonKey, lesson, st);
  }

  Object.keys(LESSONS).sort().forEach((k) => {
    const opt = document.createElement("option");
    opt.value = k;
    opt.textContent = LESSONS[k].title;
    pickerEl.appendChild(opt);
  });

  const initialLesson = normalizeLessonKey(params.get("lesson"));
  const rawStageParam = String(params.get("stage") || "").trim();
  const initialStages = (LESSONS[initialLesson] && LESSONS[initialLesson].stages) || [];
  const namedStageIdx = rawStageParam ? initialStages.findIndex((s) => s.id === rawStageParam) : -1;
  const parsedStageIdx = parseInt(rawStageParam || "0", 10);
  const initialStage = namedStageIdx >= 0
    ? namedStageIdx
    : (Number.isFinite(parsedStageIdx) && parsedStageIdx >= 0 && parsedStageIdx < initialStages.length ? parsedStageIdx : 0);
  pickerEl.value = initialLesson;
  loadStage(initialLesson, initialStage);
  spawnWorker();

  pickerEl.addEventListener("change", () => {
    const nextKey = normalizeLessonKey(pickerEl.value);
    const url = new URL(window.location.href);
    url.searchParams.set("lesson", nextKey);
    window.history.replaceState(null, "", url.toString());
    loadStage(nextKey, 0);
  });

  function runCurrentCode() {
    if (!worker) spawnWorker();
    runSeq += 1;
    runBtn.classList.add("is-pressing");
    if (runPressTimer) clearTimeout(runPressTimer);
    runPressTimer = setTimeout(() => {
      runBtn.classList.remove("is-pressing");
    }, 160);
    timingEl.classList.remove("is-ok", "is-err");
    outputEl.classList.remove("has-error", "flash-ok");
    outputEl.textContent = "Running Python 3.12...";
    worker.postMessage({
      type: "run",
      runId: runSeq,
      code: editorEl.value,
      stdin: stdinEl.value,
    });
  }

  runBtn.addEventListener("click", runCurrentCode);
  ["input", "scroll", "click", "keyup", "focus"].forEach((evName) => {
    editorEl.addEventListener(evName, syncEditorChrome);
  });
  editorEl.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      runCurrentCode();
    }
  });

  stopBtn.addEventListener("click", () => {
    runSeq += 1;
    spawnWorker();
    outputEl.classList.add("has-error");
    outputEl.textContent = "[Stopped] Worker terminated cleanly and reset to a fresh Python 3.12 runtime.";
  });

  resetBtn.addEventListener("click", () => {
    loadStage(currentLessonKey, currentStageIdx);
  });

  if (docsBtn && docsDrawer) {
    docsBtn.addEventListener("click", () => {
      docsDrawer.classList.toggle("open");
    });
  }

  if (copySampleBtn) {
    copySampleBtn.addEventListener("click", () => {
      stdinEl.value = activeSampleStdin;
      stdinEl.dispatchEvent(new Event("input", { bubbles: true }));
      copySampleBtn.classList.add("loaded");
      copySampleBtn.textContent = "Loaded into Test Inputs \u2713";
      if (copyFlashTimer) clearTimeout(copyFlashTimer);
      copyFlashTimer = setTimeout(() => {
        copySampleBtn.classList.remove("loaded");
        copySampleBtn.textContent = "Load into Test Inputs";
      }, 1800);
    });
  }

  vscodeBtn.addEventListener("click", () => {
    vscodeDrawer.classList.toggle("open");
  });

  if (params.get("docs") === "1" && docsDrawer) {
    docsDrawer.classList.add("open");
  }

  if (params.get("setup") === "1") {
    vscodeDrawer.classList.add("open");
  }

  if (params.get("autorun") === "1") {
    const scheduledLesson = currentLessonKey;
    const scheduledStage = currentStageIdx;
    setTimeout(() => {
      if (currentLessonKey === scheduledLesson && currentStageIdx === scheduledStage) {
        runCurrentCode();
      }
    }, 400);
  }
})();
