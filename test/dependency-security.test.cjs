"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("app tooling lockfile retains the available dependency security fixes", () => {
  const lock = JSON.parse(fs.readFileSync(path.join(__dirname, "../package-lock.json"), "utf8"));
  const minimum = { "shell-quote": "1.11.0", "brace-expansion": "5.0.12", compression: "1.8.2", "source-map-js": "1.2.2", uuid: "11.1.1" };
  for (const [name, version] of Object.entries(minimum)) {
    const rows = Object.entries(lock.packages).filter(([key]) => key.endsWith(`node_modules/${name}`));
    assert.ok(rows.length, `${name} is present`);
    for (const [key, row] of rows) {
      const actual = row.version.split(".").map(Number), floor = version.split(".").map(Number);
      const different = actual.findIndex((value, index) => value !== floor[index]);
      assert.ok(different === -1 || actual[different] > floor[different], `${key} must be >= ${version}`);
    }
  }
});

test("Xcode build tooling still generates its expected identifiers with patched UUID", () => {
  const project = require("xcode").project("synthetic.pbxproj");
  project.hash = { project: { objects: {} } };
  assert.match(project.generateUuid(), /^[0-9A-F]{24}$/);
});
