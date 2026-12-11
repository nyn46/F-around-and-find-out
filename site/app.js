const PHOTOS = {
  surf: [7899560, 4577846, 34151366],
  jungle: [36828568, 19137171, 35386125],
  villa: [2480608, 36828568],
  cafe: [4925944, 8165352],
  art: [3817675, 6732363, 23893406],
  dinner: [5738245, 27177294, 5638816],
  team: [3182812, 3184418, 3184465],
  wellness: [2529365, 3759658, 4498362],
  mountain: [3225517, 2387873, 710935],
  party: [1190297, 1763075, 1105666, 2747449],
  city: [3052361],
  food: [1640777],
  travel: [1051075, 733853],
};

const EXAMPLES = [
  "What if I lived in Bali as a startup founder?",
  "What if I became a successful artist?",
  "What if my everyday life felt like a vacation?",
  "What if I could live a luxury life without being rich?",
  "What if I built a million-dollar business alone?",
];

const ENGINES = [
  ["art", "Experiment Lab", "Three real experiments: easy, scary, and slightly unhinged."],
  ["travel", "Opportunity Radar", "Real links to things you did not know you could do."],
  ["villa", "Parallel Life", "A random Tuesday in the universe where you went for it."],
  ["cafe", "Living the Delusion", "The dream, this week, from where you are sitting."],
  ["party", "Serendipity Machine", "30 days of missions built to make odd things happen."],
];

const app = document.getElementById("app");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
let view = 0; // bumps on every navigation so stale pollers stop

const photo = (tag, i = 0, width = 800) => {
  const set = PHOTOS[tag] || PHOTOS.travel;
  const id = set[i % set.length];
  return `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=${width}`;
};

/** Builds an element. Text always goes in as text, never as HTML. */
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
    else if (key === "style") el.style.cssText = value;
    else el.setAttribute(key, value === true ? "" : value);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

const img = (tag, i, cls, width) => h("img", { src: photo(tag, i, width), alt: "", class: cls, loading: "lazy" });

const ticker = (words, cls = "") => {
  const run = () => words.map((w) => h("span", {}, `${w} ✦`));
  return h("div", { class: `ticker ${cls}`, "aria-hidden": "true" }, h("div", {}, run(), run(), run(), run()));
};

const block = (id, hand, title, ...children) =>
  h("section", { class: "block", id }, h("span", { class: "hand" }, hand), h("h2", {}, title), ...children);

/* ---------- saved progress (this browser only) ---------- */
const store = {
  get(id) {
    try { return { done: [], log: [], ...JSON.parse(localStorage.getItem(`fafo:${id}`)) }; }
    catch { return { done: [], log: [] }; }
  },
  set(id, data) { localStorage.setItem(`fafo:${id}`, JSON.stringify(data)); updateXp(true); },
};

const ASK_XP = { sent: 5, ghost: 10, no: 20, yes: 30 };
const askStore = {
  get(id) {
    try { return { status: {}, ...JSON.parse(localStorage.getItem(`fafoask:${id}`)) }; }
    catch { return { status: {} }; }
  },
  set(id, data) { localStorage.setItem(`fafoask:${id}`, JSON.stringify(data)); updateXp(true); },
};

function updateXp(bump) {
  let total = 0;
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith("fafo:")) {
      const data = store.get(key.slice(5));
      total += data.done.length * 10 + data.log.length * 15;
    } else if (key.startsWith("fafoask:")) {
      total += Object.values(askStore.get(key.slice(8)).status).reduce((sum, s) => sum + (ASK_XP[s] || 0), 0);
    }
  }
  const badge = document.getElementById("xp");
  badge.textContent = `${total} XP`;
  if (bump) { badge.classList.remove("bump"); void badge.offsetWidth; badge.classList.add("bump"); }
}

function confetti() {
  if (reducedMotion) return;
  const canvas = document.getElementById("confetti");
  const ctx = canvas.getContext("2d");
  canvas.width = innerWidth; canvas.height = innerHeight;
  const colors = ["#ff2e93", "#c8ff2e", "#7b3cff", "#22e4ff", "#ffffff"];
  const bits = Array.from({ length: 170 }, () => ({
    x: innerWidth / 2, y: innerHeight * 0.6,
    vx: (Math.random() - 0.5) * 18, vy: -Math.random() * 20 - 4,
    r: Math.random() * 6 + 4, a: Math.random() * 6, c: colors[Math.floor(Math.random() * colors.length)],
  }));
  let frames = 0;
  (function step() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const b of bits) {
      b.x += b.vx; b.y += b.vy; b.vy += 0.5; b.vx *= 0.99; b.a += 0.2;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a);
      ctx.fillStyle = b.c; ctx.fillRect(-b.r, -b.r / 2, b.r * 2, b.r); ctx.restore();
    }
    if (++frames < 130) requestAnimationFrame(step);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  })();
}

async function api(path, body) {
  const res = await fetch(path, body && {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Something broke (${res.status}).`);
  return data;
}

/* ---------- home ---------- */
const runCard = (run) =>
  h("a", { class: "card reveal", href: `#/run/${run.id}`, style: "text-decoration:none" },
    img(run.hero_tag, 0, "photo"),
    h("div", { class: "body" }, h("span", { class: "badge pink" }, "Universe"), h("h3", {}, run.title), h("p", {}, run.curiosity)));

async function home() {
  const input = h("input", { name: "curiosity", placeholder: "What if I…", maxlength: 500, required: true, "aria-label": "Your curiosity", autocomplete: "off" });
  const error = h("p", { class: "error", role: "alert" });
  const button = h("button", { class: "btn", type: "submit" }, "Find out →");
  const form = h("form", {
    class: "ask",
    onsubmit: async (event) => {
      event.preventDefault();
      button.disabled = true;
      try {
        const { job } = await api("/api/run", { curiosity: input.value });
        location.hash = `#/job/${job}`;
      } catch (err) { error.textContent = err.message; button.disabled = false; }
    },
  }, input, button);

  const spots = [
    ["surf", "left:3%;top:8%;--tilt:-9deg;--delay:0s"],
    ["art", "right:4%;top:6%;--tilt:8deg;--delay:-2s"],
    ["dinner", "left:7%;bottom:4%;--tilt:6deg;--delay:-4s"],
    ["party", "right:8%;bottom:6%;--tilt:-7deg;--delay:-1s"],
  ];
  const [runs, profile] = await Promise.all([api("/api/runs").catch(() => []), myProfile()]);

  app.replaceChildren(
    h("section", { class: "hero" },
      spots.map(([tag, style]) => h("div", { class: "polaroid", style, "aria-hidden": "true" }, img(tag, 0, "", 400))),
      h("div", {},
        h("p", { class: "hand" }, "the more you f*ck around, the more you find out"),
        h("h1", {}, "What's your ", h("em", {}, "curiosity?")),
        form, error,
        h("div", { class: "chips" }, EXAMPLES.map((text) =>
          h("button", { class: "chip", type: "button", onclick: () => { input.value = text; input.focus(); } }, text))),
        h("a", { class: "me-nudge", href: "#/me" },
          profile ? "Answers are tailored to you · edit" : "Want answers made for you? Tell me about yourself →"))),
    ticker(["Fuck around","Find out", "Ask for the thing", "Try the weird one", "Say yes to Tuesday"]),
    block("how", "one question in, five engines out", "What happens next",
      h("div", { class: "grid" }, ENGINES.map(([tag, name, text], i) =>
        h("article", { class: "card reveal" }, img(tag, i === 4 ? 0 : 1, "photo"),
          h("div", { class: "body" }, h("span", { class: "badge" }, `0${i + 1}`), h("h3", {}, name), h("p", {}, text)))))),
    block("ask", "new: the other half of fucking around", "The Rejection Accelerator",
      h("p", { class: "lead-in" }, "Most people never ask. Get 30 pitches to real people, collect the nos, land a yes."),
      h("a", { class: "btn lime", href: "#/ask" }, "Start asking →")),
    ticker(["Not a to-do list", "A to-find-out list", "Cheap, reversible, real"], "pink"),
    runs.length ? block("recent", "already explored", "Your universes", h("div", { class: "grid" }, runs.slice(0, 6).map(runCard))) : "",
  );
}

async function allRuns() {
  const runs = await api("/api/runs").catch(() => []);
  app.replaceChildren(block("all", "every what-if you dared to type", "My universes",
    runs.length ? h("div", { class: "grid" }, runs.map(runCard))
      : h("p", {}, "Nothing yet. ", h("a", { href: "#/" }, "Type your first what-if."))));
}

/* ---------- loading ---------- */
async function waiting(jobId) {
  const mine = view;
  const feed = h("ul", { class: "feed", "aria-live": "polite" });
  const title = h("h2", {}, "Fucking around…");
  const clock = h("p", { class: "hand" }, "usually 2 to 5 minutes. real searches take real time.");
  app.replaceChildren(h("div", { class: "loading" },
    h("div", { class: "reel", "aria-hidden": "true" },
      ["surf", "art", "mountain", "dinner", "party"].map((tag, i) =>
        h("img", { src: photo(tag, 0, 500), alt: "", style: `animation-delay:${i * 1.2}s` }))),
    title, clock, feed));

  while (view === mine) {
    let job;
    try { job = await api(`/api/jobs/${jobId}`); }
    catch (err) { title.textContent = "Lost the engine"; clock.textContent = err.message; return; }
    if (view !== mine) return;
    const lines = job.activity.length ? job.activity.slice(-6) : ["Warming up the engine"];
    if (feed.dataset.n !== String(job.activity.length)) {
      feed.dataset.n = job.activity.length;
      feed.replaceChildren(...lines.map((line) => h("li", {}, line)));
    }
    if (job.status === "done") { confetti(); location.hash = `#/${job.kind === "ladder" ? "ladder" : "run"}/${job.run_id}`; return; }
    if (job.status === "error") {
      title.textContent = "That one blew up";
      clock.textContent = job.error;
      feed.replaceChildren(h("a", { class: "btn", href: "#/" }, "Try again"));
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
}

/* ---------- one universe ---------- */
function experiments(run) {
  const colors = ["lime", "pink", ""];
  return block("lab", "01 · experiment lab", "Go test it",
    h("div", { class: "grid" }, run.experiments.map((e, i) =>
      h("article", { class: "card reveal" }, img(e.tag, i, "photo"),
        h("div", { class: "body" },
          h("span", { class: `badge ${colors[i]}` }, e.level),
          h("h3", {}, e.name),
          h("p", {}, e.hook),
          h("div", { class: "meta" }, h("span", {}, e.cost), h("span", {}, e.time)),
          h("p", { class: "first" }, `Do this first: ${e.first_action}`),
          h("details", {},
            h("summary", {}, "The full plan"),
            h("p", {}, h("b", {}, "Hypothesis: "), e.hypothesis),
            h("ol", {}, e.steps.map((s) => h("li", {}, s))),
            h("p", {}, h("b", {}, "You need: "), e.resources.join(", ")),
            h("p", {}, h("b", {}, "You might find: "), e.discover),
            h("p", {}, h("b", {}, "Counts as a win: "), e.success),
            h("p", {}, h("b", {}, "Risk: "), e.downside)))))));
}

function radar(run) {
  return block("radar", "02 · opportunity radar", "Wait, this exists?",
    h("div", { class: "grid" }, run.opportunities.map((o) =>
      h("article", { class: "card opp reveal" },
        h("div", { class: "body" },
          h("span", { class: "badge cyan" }, o.type),
          h("h3", {}, o.name),
          h("p", {}, o.why),
          h("dl", {},
            h("dt", {}, "Who"), h("dd", {}, o.eligibility),
            h("dt", {}, "By"), h("dd", {}, o.deadline),
            h("dt", {}, "Cost"), h("dd", {}, o.cost)),
          h("p", { class: "first" }, o.next_action),
          /^https?:\/\//i.test(o.url) && h("a", { class: "btn", href: o.url, target: "_blank", rel: "noopener noreferrer" }, "Open ↗"),
          o.link !== "ok" && h("p", { class: "small" }, "The site blocked the auto-check. Open it and see."))))));
}

function parallel(run) {
  const s = run.simulator;
  return block("life", "03 · alternate life simulator", "A random Tuesday",
    h("div", { class: "split" },
      h("ol", { class: "timeline" }, s.day.map((d) => h("li", { class: "reveal" }, h("b", {}, d.time), h("span", {}, d.what)))),
      h("div", { class: "collage", "aria-hidden": "true" },
        img(run.hero_tag, 1, "reveal"), img("cafe", 1, "reveal"), img("dinner", 0, "reveal"), img("wellness", 0, "reveal"))),
    h("div", { class: "grid scen" }, s.horizons.map((x) => h("div", { class: "horizon reveal" }, h("h3", {}, x.when), h("p", {}, x.story)))),
    h("div", { class: "grid scen" },
      [["lime", "If it goes great", s.optimistic], ["cyan", "Most likely", s.realistic], ["pink", "If it flops", s.downside]]
        .map(([c, label, text]) => h("article", { class: "card reveal" },
          h("div", { class: "body" }, h("span", { class: `badge ${c}` }, label), h("p", {}, text))))),
    h("p", { class: "truth reveal" }, h("b", {}, "Reality check: "), s.reality_check));
}

function delusion(run) {
  const d = run.delusion;
  return block("now", "04 · living the delusion", "Live it this week",
    h("div", { class: "swaps" }, d.swaps.map((x) =>
      h("div", { class: "swap reveal" },
        h("p", { class: "want" }, x.want),
        h("span", { class: "arrow", "aria-hidden": "true" }, "→"),
        h("div", {}, h("p", {}, x.now), h("div", { class: "meta" }, h("span", {}, x.kind), h("span", {}, x.cost)))))),
    h("p", { class: "truth reveal" }, h("b", {}, "Today: "), d.first_today));
}

function machine(run, id) {
  const state = store.get(id);
  let current = run.missions.findIndex((_, i) => !state.done.includes(i + 1));
  if (current < 0) current = 29;

  const bar = h("i");
  const count = h("p", { class: "hand" });
  const days = h("div", { class: "days" });
  const card = h("div", { class: "mission" });

  function draw() {
    const done = store.get(id).done;
    bar.style.setProperty("--p", `${(done.length / 30) * 100}%`);
    count.textContent = `${done.length}/30 found out`;
    days.replaceChildren(...run.missions.map((_, i) =>
      h("button", {
        class: `day ${done.includes(i + 1) ? "done" : ""}`, type: "button",
        "aria-pressed": String(i === current), "aria-label": `Day ${i + 1}${done.includes(i + 1) ? ", done" : ""}`,
        onclick: () => { current = i; draw(); },
      }, done.includes(i + 1) ? "✓" : String(i + 1))));
    const m = run.missions[current];
    const isDone = done.includes(current + 1);
    card.replaceChildren(
      h("span", { class: "badge lime" }, `Day ${current + 1} · new ${m.spark}`),
      h("h3", {}, m.title),
      h("p", {}, m.detail),
      h("p", {}, h("b", {}, "Budget: "), m.budget),
      h("button", {
        class: "btn lime", type: "button",
        onclick: () => {
          const data = store.get(id);
          data.done = isDone ? data.done.filter((d) => d !== current + 1) : [...data.done, current + 1];
          store.set(id, data);
          if (!isDone) confetti();
          draw();
        },
      }, isDone ? "Undo" : "I did it 🎉"));
  }
  draw();
  return block("days", "05 · serendipity machine", "30 days of finding out",
    count, h("div", { class: "progress" }, bar), days, card);
}

function logbook(run, id) {
  const text = h("textarea", { placeholder: "What did you do? What happened? What surprised you? What new door opened?", "aria-label": "What happened" });
  const list = h("ul", { class: "entries" });
  const error = h("p", { class: "error", role: "alert" });
  const draw = () => list.replaceChildren(...store.get(id).log.slice().reverse().map((e) => h("li", {}, h("b", {}, `${e.date}  `), e.text)));
  draw();
  return h("section", { class: "block log", id: "log" },
    h("span", { class: "hand" }, "feed it what you found"), h("h2", {}, "FAFO log"),
    run.insight && h("p", { class: "truth", style: "margin-bottom:1.5rem" }, h("b", {}, "What your results say: "), run.insight),
    text,
    h("div", { class: "row" },
      h("button", {
        class: "btn", type: "button",
        onclick: () => {
          if (!text.value.trim()) return;
          const data = store.get(id);
          data.log.push({ date: new Date().toLocaleDateString(), text: text.value.trim() });
          store.set(id, data);
          text.value = "";
          confetti();
          draw();
        },
      }, "Log it +15 XP"),
      h("button", {
        class: "btn lime", type: "button",
        onclick: async () => {
          const data = store.get(id);
          const notes = [...data.log.map((e) => `${e.date}: ${e.text}`), text.value.trim()].filter(Boolean).join("\n");
          try {
            const { job } = await api("/api/evolve", { id, done: data.done, notes });
            location.hash = `#/job/${job}`;
          } catch (err) { error.textContent = err.message; }
        },
      }, "Evolve my remaining days ✨")),
    error, list);
}

async function universe(id) {
  let run;
  try { run = await api(`/api/runs/${id}`); }
  catch { app.replaceChildren(block("gone", "hmm", "That universe is gone", h("a", { class: "btn", href: "#/" }, "Home"))); return; }

  const sections = [["lab", "🧪 Experiments"], ["radar", "📡 Radar"], ["life", "🪐 Parallel life"], ["now", "✨ Live it now"], ["days", "🎲 30 days"], ["poster", "🖼️ Poster"], ["log", "📓 Log"]];
  const links = sections.map(([key, label]) =>
    h("button", { type: "button", "data-for": key, onclick: () => document.getElementById(key).scrollIntoView() }, label));

  app.replaceChildren(
    h("section", { class: "run-hero" },
      h("img", { src: photo(run.hero_tag, 0, 1920), alt: "" }),
      h("div", {},
        h("p", { class: "hand" }, run.curiosity),
        h("h1", {}, run.title),
        h("p", { class: "lead" }, run.tagline),
        h("p", { class: "desire" }, `What you really want: ${run.core_desire}`))),
    h("nav", { class: "subnav", "aria-label": "Engines" }, links),
    experiments(run),
    ticker(["Real links", "Real deadlines", "Real you"]),
    radar(run),
    parallel(run),
    ticker(["No dream circumstances required", "Start this week"], "pink"),
    delusion(run),
    machine(run, id),
    posterBlock(run, id),
    logbook(run, id),
  );
  if (sessionStorage.getItem("fafo:goto") === "poster") {
    sessionStorage.removeItem("fafo:goto");
    document.getElementById("poster").scrollIntoView();
  }

  const spy = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) links.forEach((l) => l.setAttribute("aria-current", String(l.dataset.for === entry.target.id)));
    }
  }, { rootMargin: "-40% 0px -55% 0px" });
  sections.forEach(([key]) => spy.observe(document.getElementById(key)));
}

/* ---------- delusion poster ---------- */
async function drawPoster(canvas, run) {
  const p = run.poster;
  const W = 1080, H = 1920;
  const ctx = canvas.getContext("2d");
  canvas.width = W; canvas.height = H;
  await Promise.all([document.fonts.load('800 90px "Bricolage Grotesque"'), document.fonts.load('700 60px "Caveat"')]).catch(() => {});
  const picture = await new Promise((resolve) => {
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = photo(p.tag, 0, 1920);
  });
  ctx.fillStyle = "#1b0a3d";
  ctx.fillRect(0, 0, W, H);
  if (picture) {
    const s = Math.max(W / picture.width, H / picture.height);
    ctx.drawImage(picture, (W - picture.width * s) / 2, (H - picture.height * s) / 2, picture.width * s, picture.height * s);
  }
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, "rgba(18,6,43,.8)");
  shade.addColorStop(0.45, "rgba(18,6,43,.3)");
  shade.addColorStop(1, "rgba(18,6,43,.95)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  const lines = (text, maxWidth) => {
    const out = [];
    let line = "";
    for (const word of text.split(" ")) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) { out.push(line); line = word; } else line = test;
    }
    return [...out, line];
  };
  const draw = (rows, x, y, lineHeight) => rows.forEach((row, i) => ctx.fillText(row, x, y + i * lineHeight));
  ctx.textBaseline = "top";
  ctx.textAlign = "left";

  ctx.font = '700 58px "Caveat", cursive';
  ctx.fillStyle = "#c8ff2e";
  const intro = lines(run.curiosity, 920);
  draw(intro, 80, 110, 64);

  let size = 108, rows;
  do {
    ctx.font = `800 ${size}px "Bricolage Grotesque", system-ui, sans-serif`;
    rows = lines(p.headline, 920);
    size -= 8;
  } while (rows.length * (size + 16) > 640 && size > 56);
  ctx.fillStyle = "#fff8fd";
  draw(rows, 80, 110 + intro.length * 64 + 40, size + 16);

  p.stats.forEach((stat, i) => {
    const x = 80 + (i % 2) * 470, y = 1010 + Math.floor(i / 2) * 210;
    ctx.fillStyle = "rgba(255,255,255,.16)";
    ctx.strokeStyle = "rgba(255,255,255,.55)";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(x, y, 450, 190, 28); ctx.fill(); ctx.stroke();
    ctx.font = '700 42px "Caveat", cursive';
    ctx.fillStyle = "#c8ff2e";
    ctx.fillText(stat.label, x + 28, y + 18);
    ctx.font = '800 38px "Bricolage Grotesque", system-ui, sans-serif';
    ctx.fillStyle = "#fff8fd";
    draw(lines(stat.value, 394).slice(0, 3), x + 28, y + 72, 44);
  });

  ctx.fillStyle = "#ff2e93";
  ctx.beginPath(); ctx.roundRect(80, 1450, 920, 290, 36); ctx.fill();
  ctx.font = '800 56px "Bricolage Grotesque", system-ui, sans-serif';
  ctx.fillStyle = "#fff8fd";
  ctx.textAlign = "center";
  const feel = lines(p.feeling, 800);
  draw(feel, W / 2, 1450 + (290 - feel.length * 64) / 2, 64);

  ctx.font = '600 28px "Bricolage Grotesque", system-ui, sans-serif';
  ctx.fillStyle = "rgba(255,248,253,.8)";
  ctx.fillText("FAFO ENGINE · the more you f*ck around, the more you find out", W / 2, 1810);
}

function posterBlock(run, id) {
  const note = h("p", { class: "error", role: "alert" });
  const make = (label, cls) => h("button", {
    class: `btn ${cls}`, type: "button",
    onclick: async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        const { job } = await api("/api/poster", { id });
        sessionStorage.setItem("fafo:goto", "poster");
        location.hash = `#/job/${job}`;
      } catch (err) { note.textContent = err.message; button.disabled = false; }
    },
  }, label);

  if (!run.poster) {
    return block("poster", "just for fun, just for sharing", "Your delusion, as a poster",
      h("p", { class: "lead-in" }, "The dream at full volume, as a 9:16 card for stories and reels. Free, runs on your Claude plan."),
      make("Make my delusion poster", ""), note);
  }
  const canvas = h("canvas", { class: "poster", role: "img", "aria-label": `Delusion poster: ${run.poster.headline}` });
  drawPoster(canvas, run);
  return block("poster", "screenshot-worthy", "Your delusion, as a poster",
    h("div", { class: "poster-row" }, canvas,
      h("div", { class: "poster-side" },
        h("p", { class: "lead-in" }, "Post it. Tag the friend who also needs this life."),
        h("div", { class: "row" },
          h("button", {
            class: "btn lime", type: "button",
            onclick: () => canvas.toBlob((blob) => {
              const link = h("a", { href: URL.createObjectURL(blob), download: "delusion-poster.png" });
              link.click();
              URL.revokeObjectURL(link.href);
            }),
          }, "Download PNG ↓"),
          make("Remake it", "")),
        note)));
}

/* ---------- rejection accelerator ---------- */
const ASK_EXAMPLES = [
  "A brand sponsorship for my reels",
  "A speaking slot at a tech event",
  "A mentor in AI automation",
  "A perk or upgrade I'd never dare ask for",
  "A collab with a creator I admire",
];
const STATUS = [["sent", "Sent 📤"], ["yes", "Yes! 🎉"], ["no", "No 💪"], ["ghost", "Ghosted 👻"]];

function toast(text) {
  const el = h("p", { class: "toast", role: "status" }, text);
  document.body.append(el);
  setTimeout(() => el.remove(), 2600);
}

async function askHome() {
  const input = h("input", { name: "goal", placeholder: "I want to ask for…", maxlength: 500, required: true, "aria-label": "What you want to ask for", autocomplete: "off" });
  const error = h("p", { class: "error", role: "alert" });
  const button = h("button", { class: "btn", type: "submit" }, "Build my 30 asks →");
  const form = h("form", {
    class: "ask",
    onsubmit: async (event) => {
      event.preventDefault();
      button.disabled = true;
      try {
        const { job } = await api("/api/ladder", { goal: input.value });
        location.hash = `#/job/${job}`;
      } catch (err) { error.textContent = err.message; button.disabled = false; }
    },
  }, input, button);
  const ladders = await api("/api/ladders").catch(() => []);

  app.replaceChildren(
    h("section", { class: "hero ask-hero" },
      h("div", { class: "polaroid", style: "left:4%;top:10%;--tilt:-8deg;--delay:0s", "aria-hidden": "true" }, img("team", 0, "", 400)),
      h("div", { class: "polaroid", style: "right:5%;bottom:8%;--tilt:7deg;--delay:-3s", "aria-hidden": "true" }, img("party", 1, "", 400)),
      h("div", {},
        h("p", { class: "hand" }, "most people never ask. that's the whole trick."),
        h("h1", {}, "Collect ", h("em", {}, "30 nos."), " Land a yes."),
        h("p", { class: "lead-in" }, "Tell me the thing you want. I find real people and programmes to ask, write each pitch, and you keep score."),
        form, error,
        h("div", { class: "chips" }, ASK_EXAMPLES.map((text) =>
          h("button", { class: "chip", type: "button", onclick: () => { input.value = text; input.focus(); } }, text))))),
    ticker(["Ask", "Get a no", "Ask again", "Get a yes", "Ask bigger"]),
    block("how-ask", "nothing is sent for you", "How it works",
      h("div", { class: "grid" }, [
        ["team", "01 · Research", "Real targets found on the live web, each with a contact page I checked actually opens."],
        ["art", "02 · Pitch", "A short pitch in your voice for each one, plus a day-5 follow-up."],
        ["party", "03 · Score", "You send, you log. Nos give you the most XP. Rejection is the point."],
      ].map(([tag, title, text]) => h("article", { class: "card reveal" }, img(tag, 0, "photo"),
        h("div", { class: "body" }, h("h3", {}, title), h("p", {}, text)))))),
    ladders.length ? block("ladders", "your ladders", "Keep climbing",
      h("div", { class: "grid" }, ladders.map((l) =>
        h("a", { class: "card reveal", href: `#/ladder/${l.id}`, style: "text-decoration:none" },
          img(l.tag, 0, "photo"),
          h("div", { class: "body" }, h("span", { class: "badge pink" }, `${l.count} asks`), h("h3", {}, l.goal)))))) : "");
}

async function ladder(id) {
  let data;
  try { data = await api(`/api/ladders/${id}`); }
  catch { app.replaceChildren(block("gone", "hmm", "That ladder is gone", h("a", { class: "btn", href: "#/ask" }, "Back"))); return; }

  const counters = h("div", { class: "counters" });
  const bar = h("i");
  const error = h("p", { class: "error", role: "alert" });

  const pick = (index, key) => {
    const state = askStore.get(id);
    state.status[index] = state.status[index] === key ? undefined : key;
    askStore.set(id, state);
    if (state.status[index] === "no") { confetti(); toast("Rejection collected. That's progress. +20 XP"); }
    if (state.status[index] === "yes") { confetti(); toast("A YES. Screenshot this. +30 XP"); }
    paint();
  };
  const cards = data.asks.map((ask, i) => askCard(ask, i, pick));

  function paint() {
    const status = askStore.get(id).status;
    const count = (k) => Object.values(status).filter((s) => s === k).length;
    const asked = Object.values(status).filter(Boolean).length;
    counters.replaceChildren(...[["Asked", `${asked}/30`], ["Nos collected", count("no")], ["Yeses", count("yes")], ["Ghosted", count("ghost")]]
      .map(([label, value]) => h("div", {}, h("b", {}, String(value)), h("span", {}, label))));
    bar.style.setProperty("--p", `${(asked / 30) * 100}%`);
    cards.forEach((card, i) => card.paint(status[i]));
  }
  paint();

  const more = data.batches < 3
    ? h("button", {
      class: "btn lime", type: "button",
      onclick: async (event) => {
        event.currentTarget.disabled = true;
        try { const { job } = await api("/api/ladder/more", { id }); location.hash = `#/job/${job}`; }
        catch (err) { error.textContent = err.message; event.currentTarget.disabled = false; }
      },
    }, "Load 10 bolder asks →")
    : h("p", { class: "hand" }, "That's all 30. Go collect some nos.");

  app.replaceChildren(
    h("section", { class: "ladder-head" },
      h("p", { class: "hand" }, "the rejection accelerator"),
      h("h1", {}, data.goal),
      h("p", { class: "lead-in" }, data.summary),
      counters,
      h("div", { class: "progress" }, bar),
      h("p", { class: "small" }, "Nothing is sent for you. Copy the pitch, open their page, send it yourself, then log what happened.")),
    h("section", { class: "block", id: "asks" }, h("div", { class: "grid" }, cards.map((c) => c.el))),
    h("section", { class: "block" }, more, error));
}

function askCard(ask, index, onPick) {
  const buttons = STATUS.map(([key, label]) =>
    h("button", { type: "button", "data-s": key, onclick: () => onPick(index, key) }, label));
  const copy = (label, text) => {
    const button = h("button", {
      class: "copy", type: "button",
      onclick: async () => {
        await navigator.clipboard.writeText(text);
        button.textContent = "Copied ✓";
        setTimeout(() => { button.textContent = label; }, 1500);
      },
    }, label);
    return button;
  };
  const oddsColor = { likely: "lime", fair: "cyan" }[ask.odds] || "pink";
  const el = h("article", { class: "card ask reveal" },
    img(ask.tag, index, "photo", 600),
    h("div", { class: "body" },
      h("div", { class: "row" },
        h("span", { class: "badge" }, ask.target_type),
        h("span", { class: `badge ${oddsColor}` }, ask.odds),
        h("span", { class: "size", role: "img", "aria-label": `Ambition ${ask.size} of 5` }, "●".repeat(ask.size) + "○".repeat(5 - ask.size))),
      h("h3", {}, ask.target_name),
      h("p", {}, h("b", {}, "Why them: "), ask.why_them),
      h("p", { class: "first" }, h("b", {}, "The ask: "), ask.ask),
      h("p", { class: "small" }, `If yes: ${ask.what_if_yes}`),
      h("details", {},
        h("summary", {}, "Pitch, subject and follow-up"),
        h("p", {}, h("b", {}, "Subject: "), ask.subject),
        h("p", { class: "pitch" }, ask.pitch),
        h("div", { class: "row" }, copy("Copy pitch", ask.pitch), copy("Copy subject", ask.subject)),
        h("p", {}, h("b", {}, "Day-5 follow-up: "), ask.follow_up),
        copy("Copy follow-up", ask.follow_up),
        h("p", {}, h("b", {}, "Reach them: "), ask.channel)),
      /^https?:\/\//i.test(ask.url) && h("a", { class: "btn", href: ask.url, target: "_blank", rel: "noopener noreferrer" }, "Open their page ↗"),
      ask.link !== "ok" && h("p", { class: "small" }, "The site blocked the auto-check. Open it and see."),
      h("div", { class: "status", role: "group", "aria-label": "Outcome" }, buttons)));
  return {
    el,
    paint(state) {
      buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.s === state)));
      el.dataset.state = state || "";
    },
  };
}

/* ---------- about you ---------- */
const IMPORT_PROMPT = "Based only on what you already know about me, write up to 6 short bullet points that another app can use to personalise ideas for me: my city and country, my currency, my skills, what I do, what I have (space, gear, free time) and what I want. Leave out my full name, contact details, home address, employer, health, income and anything else sensitive. If you don't know something, skip it.";

const myProfile = () => api("/api/profile").then((d) => d.profile).catch(() => "");

async function aboutMe() {
  const box = h("textarea", {
    maxlength: 3000, "aria-label": "About you",
    placeholder: "- I live in…\n- I'm good at…\n- I spend my days…\n- I have… (space, gear, free weekends)\n- I want…",
  });
  box.value = await myProfile();
  const note = h("p", { class: "error", role: "status" });
  const save = async () => {
    try {
      await api("/api/profile", { profile: box.value });
      note.textContent = box.value.trim() ? "Saved. Your next search uses this." : "Nothing saved, so answers are generic.";
    } catch (err) { note.textContent = err.message; }
  };
  const forget = () => {
    if (!confirm("Delete what you saved about yourself?")) return;
    box.value = "";
    save();
  };
  const copy = h("button", {
    class: "btn", type: "button",
    onclick: async () => {
      await navigator.clipboard.writeText(IMPORT_PROMPT);
      copy.textContent = "Copied ✓";
    },
  }, "Copy the question");

  app.replaceChildren(
    h("section", { class: "ladder-head" },
      h("p", { class: "hand" }, "totally optional"),
      h("h1", {}, "About you"),
      h("p", { class: "lead-in" }, "Tell me a little and the ideas fit your city, budget and skills. Leave it empty and you get ideas that work for anyone.")),
    h("section", { class: "block me" },
      box,
      h("div", { class: "row" },
        h("button", { class: "btn lime", type: "button", onclick: save }, "Save"),
        h("button", { class: "chip", type: "button", onclick: forget }, "Forget me")),
      note,
      h("p", { class: "small" }, "Saved only in profile.md on this computer. It is never uploaded to GitHub and no other user can see it. It is sent to Claude when you generate something.")),
    block("import", "already use Claude or ChatGPT?", "Let your AI introduce you",
      h("p", { class: "lead-in" }, "Copy this question into your own chat. Paste the reply into the box above, delete anything you'd rather not share, then save."),
      h("p", { class: "me-prompt" }, IMPORT_PROMPT),
      copy));
}

/* ---------- routing ---------- */
function route() {
  view += 1;
  const [, page, arg] = location.hash.split("/");
  scrollTo({ top: 0, behavior: "instant" });
  if (page === "run" && arg) universe(arg);
  else if (page === "job" && arg) waiting(arg);
  else if (page === "ladder" && arg) ladder(arg);
  else if (page === "ask") askHome();
  else if (page === "me") aboutMe();
  else if (page === "runs") allRuns();
  else home();
}

addEventListener("hashchange", route);
updateXp();
route();
