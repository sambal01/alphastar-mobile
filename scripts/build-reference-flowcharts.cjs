"use strict";
// Documentation-only diagrams. Never loads application storage, credentials or patient data.
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "output", "flowcharts-reference-portrait");
const W = 1000, H = 1500;
const pages = [];
const esc = value => String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]));
const ports = { n: [.5, 0], s: [.5, 1], w: [0, .5], e: [1, .5] };

function page(platform, subtitle) {
  const p = { platform, slug: `alphastar-${platform}-reference`, title: `Flowchart (${platform[0].toUpperCase() + platform.slice(1)})`, subtitle, nodes: [], edges: [], notes: [] };
  pages.push(p);
  return p;
}
function node(p, id, text, cx, cy, type = "process", width = 490, height = 96, extra = {}) {
  const n = { id, text, cx, cy, type, width, height, x: cx - width / 2, y: cy - height / 2, ...extra };
  p.nodes.push(n);
  return n;
}
function junction(p, id, x, y) { return node(p, id, "", x, y, "junction", 0, 0); }
function anchor(p, id, side) {
  const n = p.nodes.find(n => n.id === id);
  if (!n) throw new Error(`Unknown node: ${id}`);
  if (n.type === "junction") return [n.cx, n.cy];
  const port = ports[side];
  const slant = n.type === "input" && ["e", "w"].includes(side) ? (side === "e" ? -10 : 10) : 0;
  return [n.x + port[0] * n.width + slant, n.y + port[1] * n.height];
}
function edge(p, from, to, label = "", options = {}) {
  const sourcePort = options.from || "s", targetPort = options.to || "n";
  p.edges.push({ from, to, label, sourcePort, targetPort, points: [anchor(p, from, sourcePort), ...(options.via || []), anchor(p, to, targetPort)], labelAt: options.at, arrow: options.arrow !== false });
}
function shape(n) {
  const { x, y, width: w, height: h } = n;
  if (n.type === "terminal") return `<ellipse cx="${n.cx}" cy="${n.cy}" rx="${w / 2}" ry="${h / 2}"/>`;
  if (n.type === "decision") return `<polygon points="${n.cx},${y} ${x + w},${n.cy} ${n.cx},${y + h} ${x},${n.cy}"/>`;
  if (n.type === "input") return `<polygon points="${x + 20},${y} ${x + w},${y} ${x + w - 20},${y + h} ${x},${y + h}"/>`;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${n.type === "process" ? 7 : 0}"/>` + (n.type === "subprocess" ? `<path d="M${x + 12} ${y}V${y + h}M${x + w - 12} ${y}V${y + h}"/>` : "");
}
function svg(p) {
  const connectors = p.edges.map(e => `<polyline points="${e.points.map(a => a.join(",")).join(" ")}"${e.arrow ? ' marker-end="url(#arrow)"' : ""}/>`).join("");
  const nodes = p.nodes.filter(n => n.type !== "junction").map(n => {
    const lines = n.text.split("\n"), size = n.font || (n.type === "decision" ? 23 : 24), lineH = n.lineHeight || 28;
    const top = n.cy - (lines.length - 1) * lineH / 2;
    return `<g class="node" data-kind="${n.type}">${shape(n)}<text data-node="${n.id}" text-anchor="middle" dominant-baseline="central" font-size="${size}">${lines.map((s, i) => `<tspan x="${n.cx}" y="${top + i * lineH}">${esc(s)}</tspan>`).join("")}</text></g>`;
  }).join("");
  const labels = p.edges.filter(e => e.label).map(e => `<text class="flow-label" x="${e.labelAt[0]}" y="${e.labelAt[1]}" text-anchor="middle" dominant-baseline="central">${esc(e.label)}</text>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="title"><title id="title">${esc(p.title)} — Alpha Star Clinic</title><defs><marker id="arrow" markerWidth="10" markerHeight="9" refX="9" refY="4.5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0L9 4.5L0 9Z" fill="#111"/></marker></defs><style>text{font-family:Arial,Helvetica,sans-serif;fill:#111}.chart-title{font-family:'Times New Roman',serif}.node{fill:white;stroke:#111;stroke-width:2}.node text{stroke:none}.edges{fill:none;stroke:#111;stroke-width:2;stroke-linejoin:round}.flow-label{font-size:22px;paint-order:stroke;stroke:white;stroke-width:7;stroke-linejoin:round}</style><rect width="1000" height="1500" fill="white"/><text class="chart-title" x="500" y="39" text-anchor="middle" font-size="34" font-weight="bold">${esc(p.title)}</text><text x="500" y="70" text-anchor="middle" font-size="20">${esc(p.subtitle)}</text><g class="edges">${connectors}</g>${nodes}${labels}<text x="500" y="1443" text-anchor="middle" font-size="20">Double-sided boxes group related tasks and their checks.</text><text x="500" y="1473" text-anchor="middle" font-size="19">${esc(p.footer)}</text></svg>`;
}
function drawio(p) {
  const styles = { terminal: "ellipse;", process: "rounded=1;arcSize=8;", subprocess: "shape=process;", input: "shape=parallelogram;", decision: "rhombus;", junction: "ellipse;opacity=0;noLabel=1;" };
  const textCell = (id, value, x, y, width, height, size, extra = "") => `<mxCell id="${id}" value="${esc(value)}" vertex="1" parent="1" style="text;html=0;align=center;fontFamily=Arial;fontSize=${size};${extra}"><mxGeometry x="${x}" y="${y}" width="${width}" height="${height}" as="geometry"/></mxCell>`;
  const vertices = p.nodes.map(n => `<mxCell id="${n.id}" value="${esc(n.text)}" vertex="1" parent="1" style="${styles[n.type]}whiteSpace=wrap;html=0;fontFamily=Arial;fontSize=${n.font || (n.type === "decision" ? 23 : 24)};fillColor=#ffffff;strokeColor=#111111;fontColor=#111111;strokeWidth=2;"><mxGeometry x="${n.x}" y="${n.y}" width="${n.width || .1}" height="${n.height || .1}" as="geometry"/></mxCell>`).join("");
  const edges = p.edges.map((e, i) => `<mxCell id="edge-${i}" edge="1" parent="1" source="${e.from}" target="${e.to}" style="edgeStyle=none;rounded=0;html=0;endArrow=${e.arrow ? "block" : "none"};endFill=1;strokeColor=#111111;strokeWidth=2;exitX=${ports[e.sourcePort][0]};exitY=${ports[e.sourcePort][1]};entryX=${ports[e.targetPort][0]};entryY=${ports[e.targetPort][1]};"><mxGeometry relative="1" as="geometry"><Array as="points">${e.points.slice(1, -1).map(a => `<mxPoint x="${a[0]}" y="${a[1]}"/>`).join("")}</Array></mxGeometry></mxCell>` + (e.label ? textCell(`label-${i}`, e.label, e.labelAt[0] - 28, e.labelAt[1] - 15, 56, 30, 22, "labelBackgroundColor=#ffffff;") : "")).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><mxfile host="app.diagrams.net" type="device"><diagram id="${p.slug}" name="${esc(p.title)}"><mxGraphModel page="1" pageScale="1" pageWidth="1000" pageHeight="1500" grid="1" gridSize="10"><root><mxCell id="0"/><mxCell id="1" parent="0"/>${textCell("title", p.title, 20, 11, 960, 43, 34, "fontFamily=Times New Roman;fontStyle=1;")}${textCell("subtitle", p.subtitle, 20, 55, 960, 28, 20)}${vertices}${edges}${textCell("legend", "Double-sided boxes group related tasks and their checks.", 20, 1427, 960, 30, 20)}${textCell("footer", p.footer, 20, 1457, 960, 30, 19)}</root></mxGraphModel></diagram></mxfile>`;
}
function segmentHits(a, b, r) {
  return a[0] === b[0] ? a[0] > r.x && a[0] < r.x + r.width && Math.max(a[1], b[1]) > r.y && Math.min(a[1], b[1]) < r.y + r.height : a[1] > r.y && a[1] < r.y + r.height && Math.max(a[0], b[0]) > r.x && Math.min(a[0], b[0]) < r.x + r.width;
}
function check(p) {
  const issues = [], boxes = p.nodes.filter(n => n.type !== "junction");
  for (const n of boxes) {
    if (n.x < 28 || n.x + n.width > 972 || n.y < 88 || n.y + n.height > 1418) issues.push(`${n.id}: outside margins`);
    if (/^(?:\d+|[A-Z]\d?)(?:\s|$)/.test(n.text)) issues.push(`${n.id}: coded display label`);
    for (const b of boxes) if (n.id < b.id && n.x < b.x + b.width + 4 && n.x + n.width + 4 > b.x && n.y < b.y + b.height + 4 && n.y + n.height + 4 > b.y) issues.push(`${n.id}: overlaps ${b.id}`);
    const exits = p.edges.filter(e => e.from === n.id);
    if (n.type !== "terminal" && !exits.length) issues.push(`${n.id}: no output`);
    if (n.type === "decision" && (exits.length !== 2 || exits.map(e => e.label).sort().join() !== "No,Yes")) issues.push(`${n.id}: incomplete Yes/No decision`);
  }
  for (const e of p.edges) {
    if (e.label && !e.labelAt) issues.push(`${e.from}: label has no location`);
    for (let i = 1; i < e.points.length; i++) {
      const a = e.points[i - 1], b = e.points[i];
      if (a[0] !== b[0] && a[1] !== b[1]) issues.push(`${e.from}->${e.to}: diagonal`);
      for (const n of boxes) if (n.id !== e.from && n.id !== e.to && segmentHits(a, b, n)) issues.push(`${e.from}->${e.to}: crosses ${n.id}`);
    }
  }
  const seen = new Set(["start"]);
  for (let i = 0; i < p.nodes.length; i++) for (const e of p.edges) if (seen.has(e.from)) seen.add(e.to);
  for (const n of p.nodes) if (!seen.has(n.id)) issues.push(`${n.id}: unreachable`);
  return issues;
}

function access(p, mobile) {
  node(p, "start", "Start", 100, 145, "terminal", 130, 56);
  node(p, "signin", mobile ? "Sign in / register\nEmail or Google\nAccount recovery" : "Clinic sign-in\nAdmin or Staff\nAccount recovery", 350, 145, "input", 270, 94);
  node(p, "security", mobile ? "Email signup: OTP+PIN → login\nGoogle: complete profile\nLogin: PIN; 2FA if enabled\nVerified recovery → sign-in" : "Verify active clinic account\nSet up / check account PIN\nApply Admin / Staff access", 715, 145, "subprocess", 350, 112, { font: mobile ? 22 : 23, lineHeight: mobile ? 25 : 26 });
  node(p, "allowed", "Access\nallowed?", 715, 265, "decision", 230, 102);
  node(p, "error", mobile ? "Show result / retry\nReturn to sign-in" : "Show error / retry", 350, 265, "input", 270, 76);
  node(p, "menu", "View dashboard\nChoose a function", 225, 350, "input", 300, 76);
  edge(p, "start", "signin", "", { from: "e", to: "w" });
  edge(p, "signin", "security", "", { from: "e", to: "w" });
  edge(p, "security", "allowed");
  edge(p, "allowed", "error", "No", { from: "w", to: "e", at: [540, 249] });
  edge(p, "error", "signin", "", { from: "n", to: "s" });
  edge(p, "allowed", "menu", "Yes", { from: "s", to: "e", via: [[715, 350]], at: [747, 331] });
}
function featureRows(p, rows, options = {}) {
  let previous = "menu";
  rows.forEach((r, i) => {
    const decision = `choose-${r.id}`, task = `task-${r.id}`, join = `merge-${r.id}`;
    node(p, decision, r.question, 225, r.y, "decision", 260, 90, { font: 22, lineHeight: 24 });
    node(p, task, r.text, 670, r.y, "subprocess", 500, r.height || 108, { font: r.font || 24, lineHeight: r.lineHeight || 28 });
    junction(p, join, 955, r.y);
    edge(p, previous, decision, i ? "No" : "", i ? { at: [270, (rows[i - 1].y + r.y) / 2] } : {});
    edge(p, decision, task, "Yes", { from: "e", to: "w", at: [388, r.y - 16] });
    // A single shared return trunk merges alternatives without stacked duplicate arrows.
    edge(p, task, join, "", { from: "e", to: "w", arrow: false });
    if (i) edge(p, `merge-${rows[i - 1].id}`, join, "", { arrow: false });
    previous = decision;
  });
  node(p, "result", options.public ? "Display information / actual outcome" : "Display actual outcome\nSaved / error / no change", 670, 1250, "input", 500, 84);
  junction(p, "finish-merge", 225, 1305);
  node(p, "exit", options.public ? "Leave site?" : "Log out?", 225, 1370, "decision", 260, 94);
  node(p, "end", options.public ? "End" : "End session", 715, 1370, "terminal", 300, 64);
  edge(p, `merge-${rows.at(-1).id}`, "result", "", { to: "e", via: [[955, 1250]] });
  edge(p, previous, "finish-merge", "No", { at: [270, (rows.at(-1).y + 45 + 1305) / 2], arrow: false });
  edge(p, "result", "finish-merge", "", { via: [[670, 1305]], to: "e", arrow: false });
  edge(p, "finish-merge", "exit");
  edge(p, "exit", "end", "Yes", { from: "e", to: "w", at: [455, 1353] });
  edge(p, "exit", "menu", "No", { from: "w", to: "w", via: [[35, 1370], [35, options.menuY || 350]], at: [68, 1353] });
}

{
  const p = page("website", "Alpha Star Clinic — Public information and app access");
  node(p, "start", "Start", 100, 145, "terminal", 130, 56);
  node(p, "open", "Open website", 350, 145, "input", 270, 80);
  node(p, "home", "Display home page", 715, 145, "input", 350, 80);
  node(p, "menu", "Website menu\nChoose a feature", 225, 300, "input", 300, 76);
  edge(p, "start", "open", "", { from: "e", to: "w" });
  edge(p, "open", "home", "", { from: "e", to: "w" });
  edge(p, "home", "menu", "", { to: "e", via: [[715, 300]] });
  featureRows(p, [
    { id: "information", y: 450, question: "Clinic\ninfo?", text: "View About / Why Us / services\nRead hours / FAQs / clinic location\nView contact details / directions" },
    { id: "help", y: 620, question: "Help Bot?", text: "Ask / choose topic · read guidance\nSwitch English / Tagalog · rate reply\nView fallback / restart or close chat" },
    { id: "support", y: 790, question: "Staff\ncontact?", text: "Open Messenger / email\nPrepare / review optional support message\nCopy / open draft; send externally" },
    { id: "download", y: 960, question: "Download\napp?", text: "Check configured official APK link\nDownload available file or show notice\nInstall separately on Android" },
    { id: "legal", y: 1130, question: "Language /\npolicies?", text: "Switch English / Tagalog\nRead Privacy Policy / Terms" }
  ], { public: true, menuY: 300 });
  p.footer = "Public website only; grouped choices return through the outcome path.";
  p.notes = [
    "Sources: alphastar-web/index.html; assets/js/main.js; assets/js/clinic-assistant.js; assets/js/clinic-assistant-flow.js.",
    "Clinic information includes About, Why Us, service descriptions, hours, FAQs, location/map and contact links. Supported site/chat language controls and legal pages are grouped.",
    "The chatbot is rule-based. It offers topic guidance, language switching, answer feedback, fallback and restart/closure. It does not perform private account or booking operations.",
    "A support message is prepared, validated and reviewed locally. Copying it or opening Messenger/an email draft does not mean it was sent. The user sends it externally.",
    "The official APK button depends on a configured download URL. Missing configuration produces a notice. Download and external installation do not create an account.",
    "No public patient login, appointment booking, private medical-record viewer or private queue lookup is added. No persistent chat/download database is assumed."
  ];
}
{
  const p = page("mobile", "Alpha Star Clinic — Patient functions (grouped overview)");
  access(p, true);
  featureRows(p, [
    { id: "booking", y: 480, question: "Book home\nservice?", text: "Choose service / slot / visit address\nReview / submit; validate availability\nSaved request awaits clinic confirmation" },
    { id: "schedule", y: 615, question: "View\nschedule?", text: "View requests / status / history\nReschedule when allowed / confirm cancel\nConfirmed visits: staff reschedules" },
    { id: "smpe", y: 750, question: "SMPE\nrecords?", text: "Fill patient sections / submit or edit\nView forms / status / medical history\nPrint or save PDF only after approval" },
    { id: "profile", y: 885, question: "Profile /\nsecurity?", text: "Edit profile / photo; save changes\nChange password / PIN / authenticator\nRead Privacy Policy / Terms" },
    { id: "notices", y: 1020, question: "Notifications?", text: "View notices / open supported linked item\nMark notices as read" },
    { id: "help", y: 1140, question: "Help /\nsupport?", text: "Rule-based bot · guidance / fallback\nEnglish / Tagalog · answer feedback\nOptional Tawk.to Agent Support" }
  ]);
  p.footer = "Home-service booking only; clinic staff confirm requests and review SMPE.";
  p.notes = [
    "Sources: src/App.tsx; src/components/RescheduleAppointment.tsx; src/components/ScheduleHistory.tsx; src/components/SecuritySettings.tsx; src/components/AuthenticatorSettings.tsx; src/lib/clinicAssistant.ts; backend/src/scheduling-routes.js; backend/src/smpe-routes.js.",
    "The access box groups alternative routes, not a mandatory sequence: email registration validates details and verifies an unexpired email OTP before PIN enrollment/account creation, then returns to sign-in; Google uses provider sign-in and required profile completion. Existing login does not require the signup OTP route. A completed signup/recovery without an admitted session follows No at Access allowed, shows its actual result and returns to sign-in; that result is not automatically an error.",
    "Login requires a permitted account, any required profile completion, an enrolled authenticator challenge only when enabled, and account PIN setup/unlock. Recovery is verified; a failed challenge cannot reach the dashboard.",
    "Home-service requests include service, available slot, required contact/address, review, confirmation of submission, validation and save. A successful submission remains pending clinic confirmation. It creates no clinic queue ticket.",
    "Current requests/history show actual statuses. Only allowed rescheduling/cancellation is offered; clinic-confirmed appointments can be canceled where allowed but rescheduling is handled by clinic staff.",
    "SMPE groups patient sections, draft handling and permitted revision/submission, current/past forms and review status. Staff review is external. Patients do not approve their forms or alter clinic-only vital signs. Printing/PDF is gated by approval.",
    "Profile includes permitted personal details and photo management. Security groups verified password, PIN, authenticator enrollment/changes/recovery, including confirmation before committing changes. Legal pages are read-only.",
    "Notifications support linked items and read states. No clear/delete-notification action is claimed because the displayed component exposes no such action.",
    "The Help Bot is custom rule-based guidance, not Tawk.to AI. It can show supported account-context guidance and navigation, English/Tagalog and feedback. Tawk.to is separate optional staff support, with secure initialization/retry and no guaranteed agent availability.",
    "The study excludes mobile clinic-visit booking, live queue tracking and payment processing even though legacy source helpers may still exist. Only the agreed study functions are represented.",
    "Grouped boxes retain validation, confirmation, draft cancellation, permission checks, save failure and retry internally. The outcome box is not an unconditional success. Logout includes confirmation and ends the patient session."
  ];
}
{
  const p = page("desktop", "Alpha Star Clinic — Admin and Staff functions (role-limited)");
  access(p, false);
  featureRows(p, [
    { id: "appointments", y: 460, question: "Home\nservice?", text: "View requests / current status / history\nConfirm / reschedule / cancel / complete\nValidate and save permitted action", height: 96, font: 23, lineHeight: 27 },
    { id: "queue", y: 565, question: "In-clinic\nqueue?", text: "Register patient / services · issue ticket\nCall / start · complete / cancel / next service\nView history · update TV Now Serving", height: 96, font: 23, lineHeight: 27 },
    { id: "smpe", y: 670, question: "Patient /\nSMPE?", text: "View patients / forms / review history\nSave allowed contact / vital-sign edits\nAcknowledge / approve · approved PDF", height: 96, font: 23, lineHeight: 27 },
    { id: "inventory", y: 775, question: "Medicine\ninventory?", text: "Search / filter stock · details / alerts\nView stock movements / history\nStaff: dispense medicine", height: 96, font: 23, lineHeight: 27 },
    { id: "profile", y: 880, question: "Accounts /\nprofile?", text: "Update own profile / photo / security\nVerify changes, then Save Changes\nStaff: read-only patient accounts", height: 96, font: 23, lineHeight: 27 },
    { id: "notices", y: 985, question: "Notifications?", text: "View notices / open linked module\nMark notices as read", height: 92, font: 23, lineHeight: 27 },
    { id: "admin", y: 1118, question: "Admin\nuser?", text: "Choose Admin tools or cancel\nAccounts / OTP · slots / capacity\nMedicine details · add / remove stock\nDaily / weekly / monthly reports\nSystem Logs / filters\nReports / logs export: PDF / Excel", height: 160, font: 22, lineHeight: 24 }
  ]);
  p.footer = "Admin gate protects account controls, slots, medicine details, reports and logs.";
  p.notes = [
    "Sources: alphastar-desktop/src/app.js; src/js/firebase-service.js; src/js/clinic-reports.js. Navigation gates and active controls take precedence over stale policy prose or unused demo screens.",
    "Desktop is for active authorized Admin/Staff accounts with required account PIN setup/verification. A Doctor account type may use Staff privileges; no patient desktop login or separate Doctor dashboard is invented.",
    "Dashboard information is role-appropriate. Shared task selection is represented as a Yes/No cascade. Every task includes applicable checks and returns through the actual outcome. The Admin user diamond explicitly excludes Staff from the Admin tools box; Admin can select a tool or cancel.",
    "Home-service requests have lists/history and permitted confirmation/reschedule/cancel/completion. They do not automatically create a clinic queue or ordered service journey. Admin configures booking slots/capacity separately.",
    "Queue registration validates patient/service selection, issues a clinic ticket and manages ordered service progress. Authorized personnel call/start, complete or confirm cancellation, advance to the next service if applicable, view history and present the TV Now Serving display.",
    "Patient/SMPE includes patient details, latest submitted forms and review history. Only allowed contact/vital-sign corrections are saved. Patient answers are read-only to reviewing staff. Acknowledgement and successful approval use the current revision; failed/stale saves do not approve. Completed/reviewed/approved forms with recorded review time support PDF export.",
    "Inventory includes searchable/filterable quantities, details, reorder/expiry indicators and movement history. Staff can dispense; Admin controls medicine add/edit/delete and stock add/remove. Changes require validation/confirmation and successful saving. No purchasing, payments or supplier-order module is added.",
    "Own profile/photo and permitted security changes require the applicable verification. Verification stages a password/PIN change; final Save Changes commits it, while Cancel discards unsaved changes. Staff patient accounts are read-only. Admin manages clinic/patient account controls; clinic account creation includes required email OTP verification.",
    "Notifications include read state and supported linked modules. Reports and System Logs are Admin-only. Reports are daily/weekly/monthly derived summaries; current inventory is a generation-time snapshot, not necessarily historical closing stock. Logs support filters. Optional PDF/Excel exports require successful generation and a confirmed save dialog; cancel produces no export.",
    "The scope excludes payments/invoices, prescriptions and unrelated laboratory integrations. Legacy/demo source branches are not treated as supported study functions.",
    "The shared outcome can be saved data, a validation/conflict/connectivity error, or cancellation/no change. A failed action never becomes a success merely by rejoining the overview. Logout ends the clinic session; signing in again begins a new run."
  ];
}

const manifest = { width: W, height: H, scale: 3, orientation: "portrait", onePagePerPlatform: true, numberedConnectors: false, referenceStyle: true, platforms: [], geometryIssues: [] };
fs.mkdirSync(OUT, { recursive: true });
for (const p of pages) {
  manifest.geometryIssues.push(...check(p).map(issue => `${p.platform}: ${issue}`));
  const folder = path.join(OUT, p.platform);
  fs.mkdirSync(folder, { recursive: true });
  const vector = svg(p), file = path.join(folder, `${p.slug}.svg`);
  fs.writeFileSync(file, vector);
  fs.writeFileSync(path.join(OUT, `${p.slug}.drawio`), drawio(p));
  fs.writeFileSync(path.join(OUT, `${p.slug}.html`), `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(p.title)}</title><style>@page{size:A4 portrait;margin:12mm}html,body{margin:0;background:white}svg{display:block;width:100%;height:auto;max-height:270mm}</style></head><body>${vector}</body></html>`);
  manifest.platforms.push({ platform: p.platform, pages: [{ ...p, svg: path.relative(ROOT, file), png: path.relative(ROOT, file.replace(/\.svg$/, ".png")), jpg: path.relative(ROOT, file.replace(/\.svg$/, ".jpg")) }] });
}
fs.writeFileSync(path.join(OUT, "manifest.json"), JSON.stringify(manifest, null, 2));
fs.writeFileSync(path.join(OUT, "FUNCTION-COVERAGE.md"), `# Alpha Star flowchart coverage\n\nThree portrait overview pages, as requested. Related operations are grouped in predefined-process boxes; this is not a button-by-button trace. The reference influences shapes, lettering and line routing only. School logos, watermarks, sample data and unsupported functions are omitted.\n\n${pages.map(p => `## ${p.title}\n\n${p.notes.map(n => `- ${n}`).join("\n")}\n`).join("\n")}\n## Reading the arrows\n\nChoose the first matching function. Yes opens its grouped task; No continues to the next choice. Related checks and actions stay inside that box. Completed, failed and canceled tasks join one outcome path, then the exit decision. No at the exit returns directly to the dashboard/menu. Merged plain lines are routing joins, not undocumented connector codes. No action path joins a success-only box.\n`);
fs.writeFileSync(path.join(OUT, "README.md"), `# Alpha Star Clinic — Reference-style portrait flowcharts\n\nOne portrait page each for website, mobile and desktop. Generated from verified source/scope on 23 October 2026. Existing earlier exports were preserved.\n\n- PNG: manuscript images, 3000 × 4500 pixels, white background.\n- JPG: matching white-background images.\n- SVG: lossless vector versions in the platform folders.\n- draw.io: one editable page per platform at this folder's root.\n- HTML: offline browser preview per platform.\n- FUNCTION-COVERAGE.md: scope, source evidence and details summarized inside each grouped task.\n\nFor a portrait manuscript, insert at approximately 15–16 cm wide with proportions locked (22.5–24 cm tall). The diagram body is approximately 10–11 pt at that width. Use a separate figure/page if the manuscript heading leaves less vertical room; do not stretch or crop the chart. Avoid screenshots of the browser/editor.\n\nDouble-sided boxes are grouped subprocesses. Decisions use Yes/No arrows; no numbered or letter-coded continuation circles are used. The Admin gate is not available to Staff. Mobile home-service requests remain separate from desktop in-clinic queues.\n\nThese are accurate grouped overviews, not a claim that every internal validation/button has its own shape. See FUNCTION-COVERAGE.md for summarized validation, failure, cancellation and role rules.\n`);
console.log(JSON.stringify({ pages: pages.length, geometryIssues: manifest.geometryIssues }, null, 2));
if (manifest.geometryIssues.length) process.exitCode = 1;
