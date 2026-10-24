/* Documentation-only vector flowcharts. Does not load application or patient data. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "output", "flowcharts");
const PDF = path.join(ROOT, "output", "pdf");
const W = 800, H = 1180;
const pages = [];
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));

function page(platform, slug, title, subtitle = "") {
  const p = { platform, slug, title, subtitle, nodes: [], edges: [], notes: [] };
  pages.push(p);
  return p;
}
function n(p, id, text, x, y, type = "process", width = 250, height) {
  height ||= type === "decision" ? 96 : type === "terminal" ? 50 : 66;
  const item = { id, text, x: x - width / 2, y, width, height, type };
  p.nodes.push(item);
  return item;
}
function mid(p, id, text, y, type = "process", height) { return n(p, id, text, 390, y, type, 250, height); }
function anchor(p, id, side) {
  const a = p.nodes.find(v => v.id === id);
  if (!a) throw Error(`${p.slug}: missing ${id}`);
  const slant = a.type === "input" ? 9 : 0;
  return { n: [a.x + a.width / 2, a.y], s: [a.x + a.width / 2, a.y + a.height], w: [a.x + slant, a.y + a.height / 2], e: [a.x + a.width - slant, a.y + a.height / 2] }[side];
}
function e(p, from, to, label = "", opts = {}) {
  const a = anchor(p, from, opts.from || "s"), b = anchor(p, to, opts.to || "n");
  const points = [a, ...(opts.via || []), b];
  const labelAt = opts.at || [a[0] + 26, (a[1] + b[1]) / 2];
  p.edges.push({ from, to, label, points, labelAt, sourcePort: opts.from || "s", targetPort: opts.to || "n" });
}
function err(p, decision, retry, y, text = "Show error") {
  const d = anchor(p, decision, "e"), r = anchor(p, retry, "e");
  y = d[1] - 31;
  if (text.length > 16) text = text.replace(" / ", " /\n");
  n(p, `${decision}-error`, text, 642, y, "process", 180, 62);
  p.errorLanes ||= [];
  const low=Math.min(d[1],r[1]), high=Math.max(d[1],r[1]);
  const lane=[755,785].find(x => !p.nodes.some(a => ![retry,`${decision}-error`].includes(a.id) && x>a.x && x<a.x+a.width && high>a.y && low<a.y+a.height) && !p.errorLanes.some(a=>a.x===x && high>a.low && low<a.high));
  if (!lane) throw Error(`${p.slug}: no clear retry lane`);
  p.errorLanes.push({x:lane,low,high});
  e(p, decision, `${decision}-error`, "No", { from: "e", to: "w", at: [533.5, d[1] - 15] });
  e(p, `${decision}-error`, retry, "", { from: "e", to: "e", via: [[lane, y + 31], [lane, r[1]]] });
}
function retryLeft(p, decision, target, lane = 55, label = "No", labelY) {
  const a = anchor(p, decision, "w"), b = anchor(p, target, "w");
  e(p, decision, target, label, { from: "w", to: "w", via: [[lane, a[1]], [lane, b[1]]], at: [a[0] - 42, labelY || a[1] - 13] });
}
function done(p, id, text, y, center = 390, width = 250) { return n(p, id, text, center, y, "terminal", width, 50); }
function note(p, text) { p.notes.push(text); }

// WEBSITE: public navigation plus two compact subprocess sheets.
{
  const p = page("website", "website-overview", "Website - Public Access", "Public information, help and app download");
  mid(p, "start", "Start", 105, "terminal");
  mid(p, "open", "Open website", 205);
  mid(p, "choose", "Choose feature", 330, "decision");
  n(p, "info", "View clinic\ninformation", 145, 530, "process", 210, 80);
  n(p, "help", "Use Help Bot", 390, 530, "subprocess", 210, 80);
  n(p, "download", "Download app", 655, 530, "subprocess", 210, 80);
  mid(p, "continue", "Keep browsing?", 790, "decision");
  mid(p, "close", "Leave website", 970);
  done(p, "end", "End", 1070);
  e(p, "start", "open"); e(p, "open", "choose");
  e(p, "choose", "info", "Information", { from: "w", via: [[145,378]], at: [157, 359] });
  e(p, "choose", "help", "Help", { at: [417,472] });
  e(p, "choose", "download", "App", { from: "e", via: [[655,378]], at: [624,359] });
  e(p, "info", "continue", "", { via: [[145,710],[390,710]] });
  e(p, "help", "continue", "");
  e(p, "download", "continue", "", { via: [[655,710],[390,710]] });
  e(p, "continue", "choose", "Yes", { from: "w", to: "n", via: [[20,838],[20,300],[390,300]], at: [213,817] });
  e(p, "continue", "close", "No"); e(p, "close", "end");
  note(p, "Clinic information includes services, hours, FAQs and contact details.");
}
{
  const p = page("website", "website-help", "Website - Help Bot", "Public rule-based guidance");
  mid(p, "start", "Open Help Bot", 115, "terminal");
  mid(p, "question", "Enter question / topic", 235, "input");
  mid(p, "supported", "Topic supported?", 365, "decision");
  n(p, "answer", "Show public\nguidance", 225, 560, "process", 240, 76);
  n(p, "fallback", "Show topics /\nclinic contacts", 585, 560, "process", 240, 76);
  mid(p, "more", "Ask another?", 785, "decision");
  done(p, "end", "Return to website", 1010);
  e(p, "start", "question"); e(p, "question", "supported");
  e(p, "supported", "answer", "Yes", { from: "w", via: [[225,413]], at: [220,395] });
  e(p, "supported", "fallback", "No", { from: "e", via: [[585,413]], at: [570,395] });
  e(p, "answer", "more", "", { via: [[225,710],[390,710]] });
  e(p, "fallback", "more", "", { via: [[585,710],[390,710]] });
  retryLeft(p, "more", "question", 45, "Yes");
  e(p, "more", "end", "No");
  note(p, "The public bot cannot access a patient's bookings or private records.");
}
{
  const p = page("website", "website-download", "Website - App Download", "Official Android app link");
  mid(p, "start", "Choose Download App", 160, "terminal");
  mid(p, "link", "Official link ready?", 345, "decision");
  n(p, "open", "Open official\ndownload link", 225, 580, "process", 240, 80);
  n(p, "missing", "Show unavailable\nguidance", 585, 580, "process", 240, 80);
  done(p, "end", "Return to website", 925);
  e(p, "start", "link");
  e(p, "link", "open", "Yes", { from: "w", via: [[225,393]], at: [220,373] });
  e(p, "link", "missing", "No", { from: "e", via: [[585,393]], at: [570,373] });
  e(p, "open", "end", "", { via: [[225,810],[390,810]] });
  e(p, "missing", "end", "", { via: [[585,810],[390,810]] });
  note(p, "Opening a download link does not install the app or create an account.");
}

// MOBILE: access, email registration and patient functions on separate sheets.
{
  const p = page("mobile", "mobile-access", "Mobile - Patient Access", "Home-service patient application");
  mid(p, "start", "Start", 90, "terminal");
  mid(p, "account", "Have an account?", 180, "decision");
  n(p, "register", "Register account", 640, 195, "subprocess", 200, 66);
  mid(p, "signin", "Email / Google sign-in", 320, "input");
  mid(p, "allowed", "Account allowed?", 425, "decision");
  mid(p, "checks", "Profile / PIN checks\n2FA only if enabled", 580, "subprocess", 84);
  mid(p, "passed", "Checks passed?", 720, "decision");
  mid(p, "dashboard", "Use patient dashboard", 870, "subprocess");
  mid(p, "logout", "Log out?", 980, "decision");
  done(p, "end", "Signed out / sign-in", 1110, 390, 250);
  e(p, "start", "account");
  e(p, "account", "register", "No", { from: "e", to: "w", at: [528,244] });
  e(p, "register", "signin", "", { from: "s", to: "e", via: [[640,353]] });
  e(p, "account", "signin", "Yes"); e(p, "signin", "allowed"); err(p, "allowed", "signin", 500);
  e(p, "allowed", "checks", "Yes"); e(p, "checks", "passed"); err(p, "passed", "checks", 815, "Retry / recover");
  e(p, "passed", "dashboard", "Yes"); e(p, "dashboard", "logout");
  retryLeft(p, "logout", "dashboard", 45, "No"); e(p, "logout", "end", "Yes");
  note(p, "Security: authenticator only if enabled; account PIN setup or unlock required.");
}
{
  const p = page("mobile", "mobile-registration", "Mobile - Email Registration", "Google uses provider sign-in and required profile completion");
  mid(p, "start", "Create email account", 90, "terminal");
  mid(p, "details", "Enter account details", 180, "input");
  mid(p, "valid", "Details valid?", 275, "decision");
  mid(p, "send", "Send email OTP", 410);
  mid(p, "otp", "Enter OTP", 505, "input");
  mid(p, "verified", "OTP verified?", 605, "decision");
  mid(p, "pin", "Create + confirm PIN", 745, "input");
  mid(p, "create", "Create account /\nsave matched PIN", 845, "subprocess", 75);
  mid(p, "saved", "Completed?", 955, "decision");
  done(p, "end", "Success - return to sign-in", 1095, 390, 310);
  e(p, "start", "details"); e(p, "details", "valid"); err(p, "valid", "details", 290, "Correct details");
  e(p, "valid", "send", "Yes"); e(p, "send", "otp"); e(p, "otp", "verified");
  err(p, "verified", "otp", 620, "Retry / resend OTP"); e(p, "verified", "pin", "Yes"); e(p, "pin", "create"); e(p, "create", "saved");
  err(p, "saved", "pin", 970, "Show error / retry"); e(p, "saved", "end", "Yes");
}
{
  const p = page("mobile", "mobile-home-service", "Mobile - Home-Service Request", "A saved request awaits clinic confirmation");
  mid(p, "start", "Open home services", 100, "terminal");
  mid(p, "select", "Select service + slot", 205, "input");
  mid(p, "details", "Enter visit details", 310, "input");
  mid(p, "review", "Review request", 420);
  mid(p, "submit", "Submit request?", 535, "decision");
  done(p, "cancel", "Return without saving", 730, 135, 220);
  mid(p, "save", "Validate + save request", 685, "subprocess");
  mid(p, "saved", "Saved successfully?", 805, "decision");
  mid(p, "pending", "Pending clinic\nconfirmation", 960, "process", 70);
  done(p, "end", "Return to dashboard", 1080);
  e(p, "start", "select"); e(p, "select", "details"); e(p, "details", "review"); e(p, "review", "submit");
  e(p, "submit", "cancel", "No", { from: "w", via: [[135,583]], at: [218,563] });
  e(p, "submit", "save", "Yes"); e(p, "save", "saved"); err(p, "saved", "details", 820, "Correct / retry");
  e(p, "saved", "pending", "Yes"); e(p, "pending", "end");
  note(p, "No clinic queue ticket is created by a home-service request.");
}
{
  const p = page("mobile", "mobile-schedule", "Mobile - Appointment Schedule", "View requests and make permitted changes");
  mid(p, "start", "Open My Schedule", 95, "terminal");
  mid(p, "view", "View own requests", 195);
  mid(p, "change", "Change a request?", 310, "decision");
  done(p, "back", "Return to dashboard", 500, 135, 220);
  mid(p, "action", "Cancel / request\nreschedule", 460, "input");
  mid(p, "allowed", "Change allowed?", 565, "decision");
  mid(p, "confirm", "Confirm change?", 715, "decision");
  mid(p, "save", "Validate + save change", 855, "subprocess");
  mid(p, "result", "Show actual result", 965);
  done(p, "end", "Return to request list", 1085);
  e(p, "start", "view"); e(p, "view", "change");
  e(p, "change", "back", "No", { from: "w", via: [[135,358]], at: [220,339] });
  e(p, "change", "action", "Yes"); e(p, "action", "allowed"); err(p, "allowed", "view", 580, "Show restriction");
  e(p, "allowed", "confirm", "Yes"); retryLeft(p, "confirm", "view", 10, "No");
  e(p, "confirm", "save", "Yes"); e(p, "save", "result"); e(p, "result", "end");
  note(p, "Confirmed visits can be rescheduled by clinic staff, not directly by patients.");
}
{
  const p = page("mobile", "mobile-smpe", "Mobile - SMPE Forms", "Patient submission and own-record viewing");
  mid(p, "start", "Open Medical Records", 90, "terminal");
  mid(p, "task", "Choose task", 195, "decision");
  n(p, "answers", "Complete patient\nsections", 225, 365, "input", 250, 80);
  n(p, "validate", "Validate + submit\nconfirmed form", 225, 520, "subprocess", 250, 85);
  n(p, "saved", "Form saved?", 225, 700, "decision", 230, 96);
  n(p, "pending", "Pending clinic\nreview", 225, 900, "process", 250, 76);
  done(p, "endnew", "Return to records", 1065, 225, 250);
  n(p, "view", "Open own form", 595, 365, "process", 250, 80);
  n(p, "approved", "Approved?", 595, 520, "decision", 230, 96);
  n(p, "pdf", "View / optional PDF", 595, 735, "process", 250, 75);
  n(p, "status", "View current status", 595, 925, "process", 250, 75);
  done(p, "endview", "Return to records", 1065, 595, 250);
  e(p, "start", "task");
  e(p, "task", "answers", "Submit", { from: "w", via: [[225,243]], at: [215,222] });
  e(p, "task", "view", "View", { from: "e", via: [[595,243]], at: [581,222] });
  e(p, "answers", "validate"); e(p, "validate", "saved");
  retryLeft(p, "saved", "answers", 45, "No");
  e(p, "saved", "pending", "Yes"); e(p, "pending", "endnew");
  e(p, "view", "approved"); e(p, "approved", "pdf", "Yes");
  e(p, "approved", "status", "No", { from: "e", to: "e", via: [[770,568],[770,962.5]], at: [747,550] });
  e(p, "pdf", "endview", "", { from: "w", to: "w", via: [[440,772.5],[440,1090]] });
  e(p, "status", "endview");
  note(p, "Patient answers stay patient-controlled; clinic personnel review the submitted form.");
}
{
  const p = page("mobile", "mobile-profile-security", "Mobile - Profile and Security", "Only supported, verified changes are saved");
  mid(p, "start", "Open Profile", 125, "terminal");
  mid(p, "choose", "Choose task", 280, "decision");
  n(p, "profile", "Edit personal\ndetails", 220, 505, "input", 250, 80);
  n(p, "security", "Change password / PIN /\nauthenticator setting", 585, 505, "subprocess", 270, 90);
  n(p, "save", "Validate + save\nconfirmed edit", 220, 720, "subprocess", 250, 80);
  n(p, "verify", "Complete required\nverification + save", 585, 720, "subprocess", 270, 80);
  mid(p, "result", "Show actual result", 950);
  done(p, "end", "Return to profile", 1070);
  e(p, "start", "choose");
  e(p, "choose", "profile", "Profile", { from: "w", via: [[220,328]], at: [210,306] });
  e(p, "choose", "security", "Security", { from: "e", via: [[585,328]], at: [595,306] });
  e(p, "profile", "save"); e(p, "security", "verify");
  e(p, "save", "result", "", { via: [[220,880],[390,880]] });
  e(p, "verify", "result", "", { via: [[585,880],[390,880]] });
  e(p, "result", "end");
  note(p, "Cancel leaves unsaved edits unchanged. Authenticator protection is optional.");
}
{
  const p = page("mobile", "mobile-help-notices", "Mobile - Help and Notifications", "Guidance, optional staff support and saved notices");
  mid(p, "start", "Patient dashboard", 110, "terminal");
  mid(p, "choose", "Choose task", 255, "decision");
  n(p, "notice", "Read notifications", 215, 445, "process", 250, 76);
  n(p, "linked", "Mark read / open\nlinked item", 215, 665, "process", 250, 80);
  n(p, "ask", "Ask Help Bot", 595, 445, "input", 250, 76);
  n(p, "reply", "Show guidance /\nfallback", 595, 590, "process", 250, 80);
  n(p, "agent", "Request agent help?", 595, 755, "decision", 250, 96);
  n(p, "support", "Open Agent Support", 595, 945, "subprocess", 250, 66);
  done(p, "end", "Return to dashboard", 1080);
  e(p, "start", "choose");
  e(p, "choose", "notice", "Notices", { from: "w", via: [[215,303]], at: [198,282] });
  e(p, "choose", "ask", "Help", { from: "e", via: [[595,303]], at: [593,282] });
  e(p, "notice", "linked"); e(p, "linked", "end", "", { via: [[215,1040],[390,1040]] });
  e(p, "ask", "reply"); e(p, "reply", "agent");
  e(p, "agent", "support", "Yes");
  e(p, "agent", "end", "No", { from: "e", to: "e", via: [[770,803],[770,1105]], at: [746,785] });
  e(p, "support", "end", "", { via: [[595,1040],[390,1040]] });
  note(p, "Tawk.to provides optional agent support; an available agent is not guaranteed.");
}

// DESKTOP: role-based access, independent clinic workflows and Admin-only tools.
{
  const p = page("desktop", "desktop-access", "Desktop - Clinic Access", "Authorized Admin and Staff accounts only");
  mid(p, "start", "Start", 90, "terminal");
  mid(p, "signin", "Enter clinic credentials", 180, "input");
  mid(p, "allowed", "Access allowed?", 275, "decision");
  mid(p, "pin", "Set up / verify PIN", 410, "subprocess");
  mid(p, "passed", "PIN accepted?", 505, "decision");
  mid(p, "role", "Administrator?", 660, "decision");
  n(p, "admin", "Use Admin\nworkspace", 225, 835, "subprocess", 250, 80);
  n(p, "staff", "Use Staff\nworkspace", 585, 835, "subprocess", 250, 80);
  mid(p, "logout", "Log out?", 980, "decision");
  done(p, "end", "End session / sign-in screen", 1110, 390, 330);
  e(p, "start", "signin"); e(p, "signin", "allowed"); err(p, "allowed", "signin", 290);
  e(p, "allowed", "pin", "Yes"); e(p, "pin", "passed"); err(p, "passed", "pin", 520, "Retry / recover");
  e(p, "passed", "role", "Yes");
  e(p, "role", "admin", "Yes", { from: "w", via: [[225,708]], at: [218,690] });
  e(p, "role", "staff", "No", { from: "e", via: [[585,708]], at: [574,690] });
  e(p, "admin", "logout", "", { via: [[225,945],[390,945]] });
  e(p, "staff", "logout", "", { via: [[585,945],[390,945]] });
  e(p, "logout", "role", "No", {from:"w",to:"n",via:[[35,1028],[35,630],[390,630]],at:[213,1007]}); e(p, "logout", "end", "Yes");
  note(p, "A Doctor account type can use the Staff role. Recovery never bypasses checks.");
}
{
  const p = page("desktop", "desktop-home-service", "Desktop - Home-Service Requests", "Request decisions are separate from clinic queues");
  mid(p, "start", "Open Appointments", 105, "terminal");
  mid(p, "list", "View requests / history", 215);
  mid(p, "select", "Select request", 325, "input");
  mid(p, "action", "Choose permitted\naction", 435, "input");
  mid(p, "confirm", "Confirm action?", 555, "decision");
  mid(p, "save", "Validate + save", 710, "subprocess");
  mid(p, "saved", "Saved successfully?", 835, "decision");
  mid(p, "status", "Update status + notices", 980);
  done(p, "end", "Return to request list", 1090);
  e(p, "start", "list"); e(p, "list", "select"); e(p, "select", "action"); e(p, "action", "confirm");
  retryLeft(p, "confirm", "list", 45, "No"); e(p, "confirm", "save", "Yes"); e(p, "save", "saved");
  err(p, "saved", "list", 850, "Show error / refresh"); e(p, "saved", "status", "Yes"); e(p, "status", "end");
  note(p, "Actions depend on status: confirm, reschedule, cancel or complete.");
}
{
  const p = page("desktop", "desktop-queue", "Desktop - In-Clinic Queue", "On-site service flow and Now Serving display");
  mid(p, "start", "Open Queue Monitoring", 90, "terminal");
  mid(p, "entry", "Select patient +\nclinic services", 185, "input");
  mid(p, "add", "Validate + add ticket", 285, "subprocess");
  mid(p, "saved", "Ticket saved?", 385, "decision");
  mid(p, "call", "Call / start service", 525);
  mid(p, "cancel", "Cancel confirmed?", 635, "decision");
  n(p, "cancelled", "Save cancellation", 655, 780, "subprocess", 220, 80);
  mid(p, "complete", "Record service\ncompletion", 780, "subprocess");
  mid(p, "more", "More services?", 875, "decision");
  mid(p, "finish", "Mark ticket completed", 1015);
  done(p, "end", "Queue history updated", 1105);
  e(p, "start", "entry"); e(p, "entry", "add"); e(p, "add", "saved"); err(p, "saved", "entry", 400, "Correct / retry");
  e(p, "saved", "call", "Yes"); e(p, "call", "cancel"); e(p, "cancel", "complete", "No");
  e(p, "cancel", "cancelled", "Yes", { from: "e", via: [[655,683]], at: [612,664] });
  e(p, "complete", "more");
  e(p, "more", "call", "Yes", { from: "w", to: "w", via: [[40,923],[40,558]], at: [213,904] });
  e(p, "more", "finish", "No"); e(p, "finish", "end");
  e(p, "cancelled", "end", "", { from: "e", to: "e", via: [[780,820],[780,1130]] });
  note(p, "Each saved queue change refreshes the queue and TV display; failures remain unsaved.");
}
{
  const p = page("desktop", "desktop-smpe", "Desktop - SMPE Review", "Review the latest submitted form");
  mid(p, "start", "Open SMPE Approval", 90, "terminal");
  mid(p, "view", "Read submitted form", 185);
  mid(p, "edit", "Edit vital signs?", 290, "decision");
  n(p, "vitals", "Edit + save\nvalid vital signs", 645, 465, "subprocess", 240, 80);
  mid(p, "latest", "Reload latest form", 580);
  mid(p, "review", "Acknowledge review", 690, "input");
  mid(p, "approve", "Approve + Complete", 790);
  mid(p, "saved", "Approval saved?", 890, "decision");
  mid(p, "history", "Approved /\nhistory updated", 1020);
  done(p, "end", "Return to records", 1105);
  e(p, "start", "view"); e(p, "view", "edit");
  e(p, "edit", "vitals", "Yes", { from: "e", via: [[645,338]], at: [610,318] });
  e(p, "edit", "latest", "No");
  e(p, "vitals", "latest", "", { from: "s", to: "e", via: [[645,613]] });
  e(p, "latest", "review"); e(p, "review", "approve"); e(p, "approve", "saved");
  err(p, "saved", "latest", 905, "Show error / reload"); e(p, "saved", "history", "Yes"); e(p, "history", "end");
  note(p, "Vital-sign save must succeed before continuing. Patient-entered answers stay read-only.");
}
{
  const p = page("desktop", "desktop-inventory", "Desktop - Medicine Inventory", "Authorized stock changes and movement history");
  mid(p, "start", "Open Inventory", 100, "terminal");
  mid(p, "view", "View stock + history", 205);
  mid(p, "change", "Enter stock /\nmedicine change", 315, "input");
  mid(p, "valid", "Details valid?", 425, "decision");
  mid(p, "confirm", "Confirm change?", 575, "decision");
  mid(p, "save", "Save stock / movement", 725, "subprocess");
  mid(p, "saved", "Saved successfully?", 835, "decision");
  mid(p, "refresh", "Refresh stock + alerts", 975);
  done(p, "end", "Return to inventory", 1090);
  e(p, "start", "view"); e(p, "view", "change"); e(p, "change", "valid"); err(p, "valid", "change", 440, "Correct details");
  e(p, "valid", "confirm", "Yes"); retryLeft(p, "confirm", "view", 40, "No");
  e(p, "confirm", "save", "Yes"); e(p, "save", "saved"); err(p, "saved", "view", 850, "Show error / refresh");
  e(p, "saved", "refresh", "Yes"); e(p, "refresh", "end");
  note(p, "Staff: permitted stock movements. Admin: medicine-detail management as well.");
}
{
  const p = page("desktop", "desktop-accounts", "Desktop - Accounts and Profile", "Account controls require the correct role");
  mid(p, "start", "Open permitted\naccount view", 90, "terminal", 60);
  mid(p, "view", "View / edit allowed details", 185);
  mid(p, "security", "Security change?", 290, "decision");
  n(p, "verify", "Verify matching\npassword / PIN", 645, 450, "subprocess", 240, 80);
  mid(p, "draft", "Keep unsaved draft", 580);
  mid(p, "savechoice", "Save Changes?", 690, "decision");
  done(p, "cancel", "Cancel - discard draft", 920, 130, 230);
  mid(p, "save", "Validate + save account", 835, "subprocess");
  mid(p, "saved", "Saved successfully?", 945, "decision");
  done(p, "end", "Show result / return", 1090);
  e(p, "start", "view"); e(p, "view", "security");
  e(p, "security", "verify", "Yes", { from: "e", via: [[645,338]], at: [605,318] });
  e(p, "security", "draft", "No"); e(p, "verify", "draft", "", { from: "s", to: "e", via: [[645,613]] });
  e(p, "draft", "savechoice");
  e(p, "savechoice", "cancel", "No", { from: "w", via: [[130,738]], at: [217,718] });
  e(p, "savechoice", "save", "Yes"); e(p, "save", "saved"); err(p, "saved", "view", 960, "Show error / retry");
  e(p, "saved", "end", "Yes");
  note(p, "Admin manages clinic/patient accounts. Staff can edit own profile; patient accounts are read-only.");
}
{
  const p = page("desktop", "desktop-reports", "Desktop - Reports and Exports", "Admin only: aggregate reports and System Logs");
  mid(p, "start", "Open Reports /\nSystem Logs", 100, "terminal", 60);
  mid(p, "choose", "Choose output", 230, "decision");
  n(p, "period", "Daily / weekly / monthly\n+ reference date", 215, 420, "input", 260, 85);
  n(p, "logs", "Filter System Logs", 595, 420, "input", 250, 85);
  n(p, "generate", "Load + generate\nsummary counts", 215, 590, "subprocess", 260, 85);
  n(p, "logview", "Load matching logs", 595, 590, "subprocess", 250, 85);
  mid(p, "preview", "Preview available result", 765);
  mid(p, "export", "Export PDF / Excel?", 870, "decision");
  done(p, "viewonly", "Return without export", 1080, 140, 240);
  n(p, "save", "Choose location /\nconfirm Save dialog", 610, 1000, "subprocess", 300, 75);
  done(p, "end", "Return to view", 1110, 610, 240);
  e(p, "start", "choose");
  e(p, "choose", "period", "Report", { from: "w", via: [[215,278]], at: [201,258] });
  e(p, "choose", "logs", "Logs", { from: "e", via: [[595,278]], at: [590,258] });
  e(p, "period", "generate"); e(p, "logs", "logview");
  e(p, "generate", "preview", "", { via: [[215,745],[390,745]] });
  e(p, "logview", "preview", "", { via: [[595,745],[390,745]] });
  e(p, "preview", "export");
  e(p, "export", "viewonly", "No", { from: "w", via: [[140,918]], at: [215,898] });
  e(p, "export", "save", "Yes", { from: "e", via: [[610,918]], at: [614,898] });
  e(p, "save", "end");
  note(p, "Load errors require refresh. Canceling the Save dialog creates no export file.");
}
{
  const p = page("desktop", "desktop-admin-controls", "Desktop - Admin Controls", "Clinic account creation and home-service slot configuration");
  mid(p, "start", "Open Admin controls", 130, "terminal");
  mid(p, "choose", "Choose task", 295, "decision");
  n(p, "account", "Enter clinic\naccount details", 220, 515, "input", 250, 85);
  n(p, "slots", "Choose service, date,\ntimes + capacity", 590, 515, "input", 270, 85);
  n(p, "create", "Verify + create\nclinic account", 220, 730, "subprocess", 250, 85);
  n(p, "configure", "Validate + save\nbooking slots", 590, 730, "subprocess", 270, 85);
  mid(p, "result", "Show actual result", 960);
  done(p, "end", "Return to Admin workspace", 1080, 390, 320);
  e(p, "start", "choose");
  e(p, "choose", "account", "Account", {from:"w",via:[[220,343]],at:[203,321]});
  e(p, "choose", "slots", "Slots", {from:"e",via:[[590,343]],at:[587,321]});
  e(p, "account", "create"); e(p, "slots", "configure");
  e(p, "create", "result", "", {via:[[220,895],[390,895]]});
  e(p, "configure", "result", "", {via:[[590,895],[390,895]]});
  e(p, "result", "end");
  note(p, "Creation includes required email verification. Staff cannot use these Admin controls.");
}

function svgNode(a) {
  const {x,y,width:w,height:h,type} = a;
  let shape;
  if (type === "decision") shape = `<polygon points="${x+w/2},${y} ${x+w},${y+h/2} ${x+w/2},${y+h} ${x},${y+h/2}"/>`;
  else if (type === "terminal") shape = `<ellipse cx="${x+w/2}" cy="${y+h/2}" rx="${w/2}" ry="${h/2}"/>`;
  else if (type === "input") shape = `<polygon points="${x+18},${y} ${x+w},${y} ${x+w-18},${y+h} ${x},${y+h}"/>`;
  else shape = `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>` + (type === "subprocess" ? `<path d="M${x+11} ${y}V${y+h}M${x+w-11} ${y}V${y+h}"/>` : "");
  const lines = a.text.split("\n");
  const font = type === "decision" ? 19 : 20;
  const lineH = 25;
  const top = y + h/2 - (lines.length-1)*lineH/2;
  const text = `<text data-node="${esc(a.id)}" text-anchor="middle" dominant-baseline="central" font-size="${font}">${lines.map((l,i)=>`<tspan x="${x+w/2}" y="${top+i*lineH}">${esc(l)}</tspan>`).join("")}</text>`;
  return `<g class="node" data-id="${a.id}" data-kind="${a.type}">${shape}${text}</g>`;
}
function svg(p, index, total) {
  const edge = p.edges.map(a => `<polyline points="${a.points.map(v=>v.join(",")).join(" ")}" marker-end="url(#arrow)"/>`).join("");
  const labels = p.edges.filter(a=>a.label).map(a => `<g><rect class="label-bg" x="${a.labelAt[0]-a.label.length*4.6-5}" y="${a.labelAt[1]-12}" width="${a.label.length*9.2+10}" height="25"/><text class="edge-label" x="${a.labelAt[0]}" y="${a.labelAt[1]}" dominant-baseline="central" text-anchor="middle">${esc(a.label)}</text></g>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="title desc"><title id="title">${esc(p.title)}</title><desc id="desc">${esc(p.subtitle)}. A manuscript flowchart with explicit action and decision arrows.</desc><defs><marker id="arrow" markerWidth="9" markerHeight="8" refX="8" refY="4" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0L8 4L0 8Z" fill="#111" stroke="none"/></marker></defs><style>text{font-family:Arial,Helvetica,sans-serif;fill:#111}.node{fill:#fff;stroke:#111;stroke-width:1.65}.node text{stroke:none}.edges{fill:none;stroke:#111;stroke-width:1.65;stroke-linejoin:round}.edge-label{font-size:17px}.label-bg{fill:#fff;stroke:none}</style><rect width="${W}" height="${H}" fill="#fff"/><text x="400" y="36" text-anchor="middle" font-size="27" font-weight="600">${esc(p.title)}</text><text x="400" y="64" text-anchor="middle" font-size="17">${esc(p.subtitle)}</text><g class="edges">${edge}</g>${p.nodes.map(svgNode).join("")}${labels}<text x="400" y="1172" text-anchor="middle" font-size="14">Alphastar Clinic | ${esc(p.platform[0].toUpperCase()+p.platform.slice(1))} | Sheet ${index+1} of ${total}</text></svg>`;
}
function drawio(group) {
  const shapes = { process: "rounded=0;", input: "shape=parallelogram;", decision: "rhombus;", terminal: "ellipse;", subprocess: "shape=process;" };
  return `<?xml version="1.0" encoding="UTF-8"?><mxfile host="app.diagrams.net" type="device">${group.map(p => `<diagram name="${esc(p.title)}" id="${p.slug}"><mxGraphModel dx="800" dy="1180" page="1" pageScale="1" pageWidth="800" pageHeight="1180" grid="1" gridSize="10"><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="title" value="${esc(p.title)}" style="text;html=0;fontSize=27;fontStyle=1;align=center;" vertex="1" parent="1"><mxGeometry x="30" y="15" width="740" height="40" as="geometry"/></mxCell><mxCell id="subtitle" value="${esc(p.subtitle)}" style="text;html=0;fontSize=17;align=center;" vertex="1" parent="1"><mxGeometry x="20" y="48" width="760" height="30" as="geometry"/></mxCell>${p.nodes.map(a=>`<mxCell id="${a.id}" value="${esc(a.text)}" style="${shapes[a.type]}whiteSpace=wrap;html=0;fontFamily=Arial;fontSize=${a.type==='decision'?19:20};fillColor=#ffffff;strokeColor=#111111;fontColor=#111111;strokeWidth=1.65;" vertex="1" parent="1"><mxGeometry x="${a.x}" y="${a.y}" width="${a.width}" height="${a.height}" as="geometry"/></mxCell>`).join("")}${p.edges.map((a,i)=>{const ports={n:[.5,0],s:[.5,1],w:[0,.5],e:[1,.5]};const s=ports[a.sourcePort],t=ports[a.targetPort];return `<mxCell id="edge-${i}" style="edgeStyle=none;rounded=0;html=0;endArrow=block;endFill=1;strokeColor=#111111;strokeWidth=1.65;exitX=${s[0]};exitY=${s[1]};entryX=${t[0]};entryY=${t[1]};" edge="1" parent="1" source="${a.from}" target="${a.to}"><mxGeometry relative="1" as="geometry"><Array as="points">${a.points.slice(1,-1).map(v=>`<mxPoint x="${v[0]}" y="${v[1]}"/>`).join("")}</Array></mxGeometry></mxCell>`+(a.label?`<mxCell id="edge-label-${i}" value="${esc(a.label)}" style="text;html=0;align=center;verticalAlign=middle;fontSize=17;fillColor=#ffffff;" vertex="1" parent="1"><mxGeometry x="${a.labelAt[0]-55}" y="${a.labelAt[1]-14}" width="110" height="28" as="geometry"/></mxCell>`:"");}).join("")}</root></mxGraphModel></diagram>`).join("")}</mxfile>`;
}
function geometryCheck(p) {
  const issues = [];
  for (const a of p.nodes) if (a.x<0 || a.x+a.width>W || a.y<80 || a.y+a.height>H-20) issues.push(`${a.id}: outside printable area`);
  for (const a of p.edges) {
    for (let i=1;i<a.points.length;i++) {
      const [x1,y1]=a.points[i-1],[x2,y2]=a.points[i];
      if (x1!==x2 && y1!==y2) issues.push(`${a.from}->${a.to}: diagonal segment`);
      for (const b of p.nodes) {
        if ([a.from,a.to].includes(b.id)) continue;
        const inset=2;
        const hit = x1===x2 ? x1>b.x+inset && x1<b.x+b.width-inset && Math.max(y1,y2)>b.y+inset && Math.min(y1,y2)<b.y+b.height-inset : y1>b.y+inset && y1<b.y+b.height-inset && Math.max(x1,x2)>b.x+inset && Math.min(x1,x2)<b.x+b.width-inset;
        if(hit)issues.push(`${a.from}->${a.to}: crosses ${b.id}`);
      }
    }
  }
  for (const a of p.nodes) {
    const outgoing=p.edges.filter(v=>v.from===a.id);
    if(a.type==='decision' && outgoing.length!==2 && a.id!=='choose' && a.id!=='task') issues.push(`${a.id}: expected two decision paths`);
    if(a.type==='decision' && outgoing.some(v=>!v.label)) issues.push(`${a.id}: missing decision label`);
    if(a.type!=='terminal' && outgoing.length===0) issues.push(`${a.id}: dangling action`);
  }
  return issues;
}

fs.mkdirSync(OUT,{recursive:true}); fs.mkdirSync(PDF,{recursive:true});
const manifest={ width:W,height:H,platforms:[],geometryIssues:[] };
for(const platform of ["website","mobile","desktop"]){
  const group=pages.filter(p=>p.platform===platform);
  const folder=path.join(OUT,platform); fs.mkdirSync(folder,{recursive:true});
  const entries=group.map((p,i)=>{
    const vector=svg(p,i,group.length);
    fs.writeFileSync(path.join(folder,`${p.slug}.svg`),vector);
    manifest.geometryIssues.push(...geometryCheck(p).map(v=>`${p.slug}: ${v}`));
    return {slug:p.slug,title:p.title,notes:p.notes,svg:path.relative(ROOT,path.join(folder,`${p.slug}.svg`)),png:path.relative(ROOT,path.join(folder,`${p.slug}.png`)),nodes:p.nodes,edges:p.edges};
  });
  fs.writeFileSync(path.join(OUT,`alphastar-${platform}-flowcharts.drawio`),drawio(group));
  const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Alphastar ${platform} flowcharts</title><style>@page{size:A4 portrait;margin:0}*{box-sizing:border-box}html,body{margin:0;background:#fff}.sheet{width:210mm;height:297mm;padding:8mm 9mm;break-after:page;display:flex;align-items:center;justify-content:center}.sheet:last-child{break-after:auto}.sheet svg{width:100%;height:100%;object-fit:contain}</style></head><body>${group.map((p,i)=>`<section class="sheet">${svg(p,i,group.length)}</section>`).join("")}</body></html>`;
  fs.writeFileSync(path.join(OUT,`alphastar-${platform}-flowcharts.html`),html);
  manifest.platforms.push({platform,pages:entries,pdf:path.relative(ROOT,path.join(PDF,`alphastar-${platform}-flowcharts.pdf`))});
}
fs.writeFileSync(path.join(OUT,"manifest.json"),JSON.stringify(manifest,null,2));
console.log(JSON.stringify({sheets:pages.length,platforms:manifest.platforms.map(v=>({platform:v.platform,pages:v.pages.length})),geometryIssues:manifest.geometryIssues},null,2));
if(manifest.geometryIssues.length)process.exitCode=1;
