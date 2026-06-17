/* ============================================================
   Copland OS Enterprise — Communication Console
   ============================================================ */
(function () {
  "use strict";

  const messages = document.getElementById("messages");
  const field = document.getElementById("chatField");
  const btnSend = document.getElementById("btnSend");
  const btnClear = document.getElementById("btnClear");
  const chatLog = document.getElementById("chatLog");
  const consoleTick = document.getElementById("consoleTick");
  const waveLabel = document.getElementById("waveLabel");
  const videoImg = document.querySelector("#videoBody img");

  const defaultName = "Cosmo";

  let userName = localStorage.getItem("lainUserName") || defaultName;

  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  /* ---------- ask the RAG backend (src/index.ts) ---------- */
  async function askLain(question) {
    const res = await fetch("/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, userName }),
    });
    const data = await res.json();
    return data.error || data.answer || "...";
  }

  /* ---------- message rendering ---------- */
  function appendMessage(tag, text, cls) {
    const wrap = document.createElement("div");
    wrap.className = "msg";
    const t = document.createElement("span");
    t.className = "tag " + cls;
    t.textContent = "[" + tag + "] : ";
    const b = document.createElement("span");
    b.className = "body";
    wrap.appendChild(t);
    wrap.appendChild(b);
    messages.appendChild(wrap);
    chatLog.scrollTop = chatLog.scrollHeight;
    return b;
  }

  function typeInto(el, text, done) {
    if (reduceMotion) {
      el.textContent = text;
      if (done) done();
      return;
    }
    const cur = document.createElement("span");
    cur.className = "cursor";
    el.after ? el.parentNode.appendChild(cur) : el.appendChild(cur);
    let i = 0;
    const tick = () => {
      el.textContent = text.slice(0, i);
      chatLog.scrollTop = chatLog.scrollHeight;
      if (i++ < text.length) {
        setTimeout(tick, 22 + Math.random() * 30);
      } else {
        cur.remove();
        if (done) done();
      }
    };
    tick();
  }

  /* ---------- send flow ---------- */
  let busy = false;
  async function send() {
    const text = field.value.trim();
    if (!text || busy) return;
    busy = true;
    appendMessage(userName, "", "tag-user").textContent = text;
    field.value = "";
    autosize();

    const body = appendMessage("Lain", "", "tag-lain");
    body.classList.add("pending");
    body.textContent = "connecting...";
    waveTalk(true);

    let reply;
    try {
      reply = await askLain(text);
    } catch (err) {
      reply = "...the connection to the Wired was lost.";
    }

    body.classList.remove("pending");
    body.textContent = "";
    typeInto(body, reply, () => {
      waveTalk(false);
      busy = false;
      field.focus();
    });
  }

  btnSend.addEventListener("click", send);
  btnClear.addEventListener("click", () => {
    messages.innerHTML = "";
    field.value = "";
    autosize();
    field.focus();
  });

  field.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  });

  /* ---------- auto-grow textarea ---------- */
  function autosize() {
    field.style.height = "auto";
    field.style.height = Math.min(field.scrollHeight, 120) + "px";
  }
  field.addEventListener("input", autosize);

  /* ---------- console ticker ---------- */
  const TICKS = [
    "> awaiting protocol seven . . .",
    "> packets routed via knights node",
    "> memory layer 0x7f sync ok",
    "> the wired hums quietly . . .",
    "> phantoma signal: nominal",
  ];
  let tIdx = 0;
  if (!reduceMotion) {
    setInterval(() => {
      tIdx = (tIdx + 1) % TICKS.length;
      consoleTick.textContent = TICKS[tIdx];
    }, 3200);
  }

  /* ============================================================
     TALKING WAVE  (canvas)
     ============================================================ */
  const canvas = document.getElementById("waveCanvas");
  const ctx = canvas.getContext("2d");
  let W = 0,
    H = 0,
    talking = false,
    phase = 0;

  function fitCanvas() {
    const r = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    W = r.width;
    H = r.height;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", fitCanvas);

  function waveTalk(on) {
    talking = on;
    waveLabel.textContent = on ? "transmitting" : "idle";
    if (videoImg)
      videoImg.src = on ? "./gifs/answering.gif" : "./gifs/initial.gif";
  }

  function drawWave() {
    ctx.clearRect(0, 0, W, H);
    const mid = H / 2;
    const bars = 48;
    const gap = W / bars;
    ctx.lineWidth = Math.max(2, gap * 0.45);
    ctx.lineCap = "round";
    for (let i = 0; i < bars; i++) {
      const x = gap * i + gap / 2;
      const base = Math.sin(phase + i * 0.4) * 0.5 + 0.5;
      const amp = talking
        ? (Math.sin(phase * 2.3 + i) * 0.5 + 0.5) *
          (0.25 + Math.random() * 0.75)
        : base * 0.18;
      const h = amp * (H * 0.42) + 2;
      const alpha = talking ? 0.9 : 0.4;
      ctx.strokeStyle = `rgba(102,205,221,${alpha})`;
      ctx.beginPath();
      ctx.moveTo(x, mid - h);
      ctx.lineTo(x, mid + h);
      ctx.stroke();
    }
    // baseline glow
    ctx.strokeStyle = "rgba(102,205,221,.25)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, mid);
    ctx.lineTo(W, mid);
    ctx.stroke();

    phase += talking ? 0.22 : 0.05;
    requestAnimationFrame(drawWave);
  }

  /* ---------- nav links (mock dialogs) ---------- */
  document.querySelectorAll(".navi-links a").forEach((a) => {
    a.addEventListener("click", (e) => {
      e.preventDefault();
      const page = a.dataset.page;
      const body = appendMessage("Lain", "", "tag-lain");
      const blurbs = {
        status: "All layers responsive. Connection to the Wired: stable.",
        passes: "AI Lain Passes — access grade GRANTED. Welcome, Cosmo.",
        about:
          "Copland OS Enterprise · Communication Console v1.0.5 · TachibanaLab.",
      };
      typeInto(body, blurbs[page] || "...");
    });
  });

  /* ============================================================
     DRAGGABLE SIDE WINDOWS  (confined to the right-side canvas)
     ============================================================ */
  function initDraggableWindows() {
    const stack = document.querySelector(".side-stack");
    if (!stack) return;
    let z = 10;
    stack.querySelectorAll(".win").forEach((win) => {
      const handle = win.querySelector(".title-bar");
      if (!handle) return;
      handle.addEventListener("mousedown", (e) => {
        e.preventDefault();
        win.style.zIndex = ++z;
        const winRect = win.getBoundingClientRect();
        const offsetX = e.clientX - winRect.left;
        const offsetY = e.clientY - winRect.top;

        const onMove = (ev) => {
          const parent = stack.getBoundingClientRect();
          // clamp inside the right-side canvas → never crosses into the chat
          const maxLeft = Math.max(0, stack.clientWidth - win.offsetWidth);
          const maxTop = Math.max(0, stack.clientHeight - win.offsetHeight);
          let left = ev.clientX - parent.left - offsetX;
          let top = ev.clientY - parent.top - offsetY;
          left = Math.max(0, Math.min(left, maxLeft));
          top = Math.max(0, Math.min(top, maxTop));
          win.style.left = left + "px";
          win.style.top = top + "px";
          win.style.right = "auto";
          win.style.bottom = "auto";
        };
        const onUp = () => {
          document.removeEventListener("mousemove", onMove);
          document.removeEventListener("mouseup", onUp);
        };
        document.addEventListener("mousemove", onMove);
        document.addEventListener("mouseup", onUp);
      });
    });
  }

  /* ---------- boot ---------- */
  function boot() {
    document.getElementById("userName").textContent = userName;

    fitCanvas();
    initDraggableWindows();
    drawWave();
    autosize();
    field.focus();
    const greet = appendMessage("Lain", "", "tag-lain");
    setTimeout(() => {
      waveTalk(true);
      typeInto(
        greet,
        `Hello, ${userName}. Let's all love Lain. Ask me anything.`,
        () => waveTalk(false),
      );
    }, 700);

    // Set name contribution

    document.getElementById("set-name").addEventListener("click", () => {
      const next = prompt(
        "You respond to a name… or does the name respond for you?",
        userName,
      )?.trim();
      if (!next) return;
      userName = next;
      localStorage.setItem("lainUserName", userName);
      document.getElementById("userName").textContent = userName;
    });
  }

  window.addEventListener("load", boot);
})();
