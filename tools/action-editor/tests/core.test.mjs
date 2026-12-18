// Run: node --test tools/action-editor/tests/core.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { dirHandle } from "./fake-fs.mjs";

const html = fs.readFileSync(new URL("../action-editor.html", import.meta.url), "utf8");
vm.runInThisContext(html.match(/<script id="core">([\s\S]*?)<\/script>/)[1]);
const Core = globalThis.Core;

// Same layout and CRLF line endings as the files written by the recorder on Windows.
const takeJson = (stem, { start = 3.5, end = 3.75, cue = true, activity = "fall" } = {}) =>
  JSON.stringify(
    {
      schema: 2,
      session: "2026-11-29",
      room: "a",
      volunteer: "p01",
      activity,
      activity_name: "ล้มไปข้างหน้า",
      label: "fall",
      train: true,
      t_start: 1000,
      duration_s: 10.0,
      cue: cue ? { offset_s: 3.0, csv_row: 300 } : null,
      action_start_s: start,
      action_end_s: end,
      action_times: "estimated from CSI motion (0.25 s blocks)",
      quality: { action_start_s: start, action_end_s: end, warnings: [] },
      take_id: `p01/${stem}`,
      file: `2026-11-29/p01/${stem}.bin`,
      files: { csv: `${stem}.csv`, json: `${stem}.json` },
    },
    null,
    2,
  ).replace(/\n/g, "\r\n");

const LABELS =
  "file,room,volunteer,action,label,trial,action_start_s,action_end_s,baseline_file,note\r\n" +
  '2026-11-29/p01/a_p01_fall_01.bin,a,p01,fall,fall,1,3.5,3.75,x.bin,"ลื่น, ""แรง"""\r\n' +
  "2026-11-29/p01/a_p01_fall_02.bin,a,p01,fall,fall,2,3.5,3.75,x.bin,\r\n";
const MANIFEST =
  "take_id,verdict,action_start_s,action_end_s,note\r\n" +
  "p01/a_p01_fall_01,pass,3.5,3.75,\r\n" +
  "p01/a_p01_fall_02,pass,3.5,3.75,\r\n";

function makeDataset() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ae-"));
  const vol = path.join(root, "2026-11-29", "p01");
  fs.mkdirSync(vol, { recursive: true });
  for (const stem of ["a_p01_fall_01", "a_p01_fall_02"]) {
    fs.writeFileSync(path.join(vol, `${stem}.json`), takeJson(stem));
    fs.writeFileSync(path.join(vol, `${stem}.csv`), "Timestamp,RSSI,Sub_0\r\n1000.0,-40,0\r\n");
  }
  fs.writeFileSync(path.join(vol, "._a_p01_fall_01.json"), "junk");
  fs.mkdirSync(path.join(root, "2026-11-29", "_discarded"));
  fs.writeFileSync(path.join(root, "2026-11-29", "_discarded", "x.json"), takeJson("x"));
  fs.writeFileSync(path.join(root, "labels.csv"), LABELS);
  fs.writeFileSync(path.join(root, "2026-11-29", "manifest.csv"), MANIFEST);
  return root;
}
const read = (...p) => fs.readFileSync(path.join(...p), "utf8");

test("seconds are written the way Python writes floats", () => {
  assert.equal(Core.formatSeconds(3), "3.0");
  assert.equal(Core.formatSeconds(2.1000000001), "2.1");
  assert.equal(Core.formatSeconds(3.25), "3.25");
  assert.equal(Core.formatSeconds(0), "0.0");
  assert.equal(Core.formatSeconds(null), "null");
});

test("editing a take JSON changes only the three top-level lines", () => {
  const before = takeJson("a_p01_fall_01");
  const after = Core.editTakeJson(before, { start: 2, end: 4.35 });
  const a = before.split("\r\n");
  const b = after.split("\r\n");
  assert.equal(a.length, b.length);
  assert.deepEqual(
    b.filter((line, i) => line !== a[i]),
    [
      '  "action_start_s": 2.0,',
      '  "action_end_s": 4.35,',
      '  "action_times": "manual (action_editor)",',
    ],
  );
  assert.equal(JSON.parse(after).quality.action_start_s, 3.5);
});

test("editing a take JSON that lacks the fields is an error", () => {
  assert.throws(() => Core.editTakeJson('{\n  "a": 1\n}', { start: 1, end: 2 }));
});

test("editing a CSV table changes only the two cells of the matching row", () => {
  const { text, found } = Core.editCsvTable(
    LABELS,
    "file",
    new Map([["2026-11-29/p01/a_p01_fall_01.bin", { start: 2, end: 4.5 }]]),
  );
  assert.equal(text, LABELS.replace('1,3.5,3.75,x.bin,"', '1,2.0,4.5,x.bin,"'));
  assert.deepEqual([...found], ["2026-11-29/p01/a_p01_fall_01.bin"]);
});

test("a CSV table keeps its BOM and writes empty cells for no window", () => {
  const { text } = Core.editCsvTable(
    "﻿" + MANIFEST,
    "take_id",
    new Map([["p01/a_p01_fall_02", { start: null, end: null }]]),
  );
  assert.equal(text, "﻿" + MANIFEST.replace("fall_02,pass,3.5,3.75,", "fall_02,pass,,,"));
});

test("window limits", () => {
  assert.equal(Core.checkWindow(1, 2, 10), null);
  assert.equal(Core.checkWindow(null, null, 10), null);
  assert.ok(Core.checkWindow(2, 2, 10));
  assert.ok(Core.checkWindow(-0.1, 2, 10));
  assert.ok(Core.checkWindow(1, 10.1, 10));
  assert.ok(Core.checkWindow(1, null, 10));
});

test("moving a window keeps its length and stays inside the take", () => {
  assert.deepEqual(Core.shiftWindow(3, 4.5, -1, 10), { start: 2, end: 3.5 });
  assert.deepEqual(Core.shiftWindow(3, 4.5, -9, 10), { start: 0, end: 1.5 });
  assert.deepEqual(Core.shiftWindow(3, 4.5, 99, 10), { start: 8.5, end: 10 });
});

test("signal parsing keeps the 52 data subcarriers and times from the take start", () => {
  const header = ["Timestamp", "RSSI", ...Array.from({ length: 64 }, (_, i) => `Sub_${i}`)];
  const row = (t) => [t, -40, ...Array.from({ length: 64 }, (_, i) => i)].join(",");
  const sig = Core.parseSignal([header.join(","), row(1000.5), row(1001.0)].join("\r\n"), 1000);
  assert.deepEqual(sig.t, [0.5, 1]);
  assert.equal(sig.amp[0].length, 52);
  assert.equal(sig.amp[0][0], 38);
  assert.equal(sig.amp[0][51], 26);
});

test("motion is zero while the signal is flat and rises when it changes", () => {
  const t = Array.from({ length: 200 }, (_, i) => i / 100);
  const amp = t.map((x, i) => [x < 1 ? 10 : i % 2 ? 20 : 0]);
  const m = Core.motionCurve({ t, amp });
  assert.equal(m[50], 0);
  assert.ok(m[150] > 5);
});

test("scanning lists takes and skips AppleDouble and discarded files", async () => {
  const ds = await Core.scanDataset(dirHandle(makeDataset()));
  assert.deepEqual(
    ds.takes.map((t) => t.meta.take_id),
    ["p01/a_p01_fall_01", "p01/a_p01_fall_02"],
  );
  assert.equal(ds.labels.length, 1);
  assert.equal(ds.manifests.length, 1);
  assert.deepEqual(ds.problems, []);
});

test("saving updates JSON, labels and manifest of edited takes only", async () => {
  const root = makeDataset();
  const vol = path.join(root, "2026-11-29", "p01");
  const ds = await Core.scanDataset(dirHandle(root));
  const untouched = read(vol, "a_p01_fall_02.json");
  const signal = read(vol, "a_p01_fall_01.csv");

  const result = await Core.saveAll(ds, new Map([[ds.takes[0].path, { start: 2, end: 4.5 }]]));

  assert.deepEqual(result.failed, []);
  assert.deepEqual(result.warnings, []);
  assert.deepEqual(result.saved, [ds.takes[0].path]);
  const meta = JSON.parse(read(vol, "a_p01_fall_01.json"));
  assert.equal(meta.action_start_s, 2);
  assert.equal(meta.action_end_s, 4.5);
  assert.match(read(root, "labels.csv"), /fall_01\.bin,a,p01,fall,fall,1,2\.0,4\.5,/);
  assert.match(read(root, "labels.csv"), /fall_02\.bin,a,p01,fall,fall,2,3\.5,3\.75,/);
  assert.match(read(root, "2026-11-29", "manifest.csv"), /fall_01,pass,2\.0,4\.5,/);
  assert.equal(read(vol, "a_p01_fall_02.json"), untouched);
  assert.equal(read(vol, "a_p01_fall_01.csv"), signal);
  assert.equal(ds.takes[0].meta.action_start_s, 2);
});

test("saving warns when there is no labels.csv or manifest.csv", async () => {
  const root = makeDataset();
  fs.rmSync(path.join(root, "labels.csv"));
  fs.rmSync(path.join(root, "2026-11-29", "manifest.csv"));
  const ds = await Core.scanDataset(dirHandle(root));
  const result = await Core.saveAll(ds, new Map([[ds.takes[0].path, { start: 2, end: 4 }]]));
  assert.equal(result.saved.length, 1);
  assert.equal(result.warnings.length, 2);
});

test("saving writes nothing when any window is invalid", async () => {
  const root = makeDataset();
  const ds = await Core.scanDataset(dirHandle(root));
  const before = read(root, "labels.csv");
  await assert.rejects(
    Core.saveAll(
      ds,
      new Map([
        [ds.takes[0].path, { start: 2, end: 4 }],
        [ds.takes[1].path, { start: 5, end: 4 }],
      ]),
    ),
  );
  assert.equal(read(root, "labels.csv"), before);
  assert.equal(JSON.parse(read(root, "2026-11-29", "p01", "a_p01_fall_01.json")).action_start_s, 3.5);
});

test("a take whose file cannot be written stays unsaved and is reported", async () => {
  const root = makeDataset();
  const ds = await Core.scanDataset(dirHandle(root, { failWrite: "a_p01_fall_01.json" }));
  const result = await Core.saveAll(ds, new Map([[ds.takes[0].path, { start: 2, end: 4 }]]));
  assert.deepEqual(result.saved, []);
  assert.equal(result.failed.length, 1);
});

const outDir = () => fs.mkdtempSync(path.join(os.tmpdir(), "ae-out-"));
const snapshot = (dir) =>
  Object.fromEntries(
    fs
      .readdirSync(dir, { recursive: true })
      .filter((p) => fs.statSync(path.join(dir, p)).isFile())
      .sort()
      .map((p) => [p, fs.readFileSync(path.join(dir, p)).toString("base64")]),
  );

test("export makes a full edited copy and leaves the source untouched", async () => {
  const root = makeDataset();
  const bin = Buffer.from([0xa5, 0x5a, 0x00, 0xff, 0x80]);
  fs.writeFileSync(path.join(root, "2026-11-29", "p01", "a_p01_fall_01.bin"), bin);
  const source = snapshot(root);
  const parent = outDir();
  const handle = dirHandle(root);
  const ds = await Core.scanDataset(handle);

  const result = await Core.exportDataset(
    handle,
    dirHandle(parent),
    "set_edited",
    new Map([[ds.takes[0].path, { start: 2, end: 4.5 }]]),
  );

  assert.deepEqual(result.failed, []);
  assert.deepEqual(snapshot(root), source);
  const copy = path.join(parent, "set_edited");
  const changed = [
    path.join("2026-11-29", "manifest.csv"),
    path.join("2026-11-29", "p01", "a_p01_fall_01.json"),
    "labels.csv",
  ];
  const exported = snapshot(copy);
  // Hidden files (AppleDouble) are not part of the dataset and are not copied.
  const expected = Object.keys(source).filter((p) => !path.basename(p).startsWith("."));
  assert.deepEqual(Object.keys(exported), expected);
  assert.deepEqual(
    expected.filter((p) => exported[p] !== source[p]),
    changed,
  );
  assert.equal(JSON.parse(read(copy, "2026-11-29", "p01", "a_p01_fall_01.json")).action_start_s, 2);
  assert.equal(result.ds.takes.length, 2);
  assert.equal(ds.takes[0].meta.action_start_s, 3.5);
});

test("export refuses an existing folder, or one inside the dataset", async () => {
  const root = makeDataset();
  const handle = dirHandle(root);
  const parent = outDir();
  fs.mkdirSync(path.join(parent, "taken"));
  await assert.rejects(Core.exportDataset(handle, dirHandle(parent), "taken", new Map()));
  await assert.rejects(Core.exportDataset(handle, handle, "new", new Map()));
  await assert.rejects(
    Core.exportDataset(handle, dirHandle(path.join(root, "2026-11-29")), "new", new Map()),
  );
  assert.ok(!fs.existsSync(path.join(root, "new")));
});

test("export creates nothing when a window is invalid", async () => {
  const root = makeDataset();
  const handle = dirHandle(root);
  const parent = outDir();
  const ds = await Core.scanDataset(handle);
  await assert.rejects(
    Core.exportDataset(
      handle,
      dirHandle(parent),
      "out",
      new Map([[ds.takes[0].path, { start: 5, end: 4 }]]),
    ),
  );
  assert.deepEqual(fs.readdirSync(parent), []);
});

test("excluding a take from training changes its top-level train line", () => {
  const before = takeJson("a_p01_fall_01");
  const out = Core.editTakeJson(before, { start: 3.5, end: 3.75, train: false });
  assert.equal(JSON.parse(out).train, false);
  assert.equal(out.split("\r\n").length, before.split("\r\n").length);
  assert.equal(JSON.parse(Core.editTakeJson(out, { start: 3.5, end: 3.75, train: true })).train, true);
});

test("the labels note gets and loses the recorder's excluded mark without a new column", () => {
  const key = "2026-11-29/p01/a_p01_fall_01.bin";
  const other = "2026-11-29/p01/a_p01_fall_02.bin";
  const off = { start: 3.5, end: 3.75, train: false };
  const marked = Core.editCsvTable(LABELS, "file", new Map([[key, off], [other, off]]), {
    markTrain: true,
  }).text;
  assert.equal(
    marked,
    LABELS.replace('"ลื่น, ""แรง"""', '"ลื่น, ""แรง""; ไม่ใช้ฝึก"').replace(
      "x.bin,\r\n",
      "x.bin,ไม่ใช้ฝึก\r\n",
    ),
  );
  const on = { ...off, train: true };
  const back = Core.editCsvTable(marked, "file", new Map([[key, on], [other, on]]), {
    markTrain: true,
  }).text;
  assert.equal(back, LABELS);
});

test("saving an excluded take marks JSON and labels but not the manifest note", async () => {
  const root = makeDataset();
  const ds = await Core.scanDataset(dirHandle(root));
  await Core.saveAll(ds, new Map([[ds.takes[0].path, { start: 3.5, end: 3.75, train: false }]]));
  assert.equal(JSON.parse(read(root, "2026-11-29", "p01", "a_p01_fall_01.json")).train, false);
  assert.match(read(root, "labels.csv"), /ไม่ใช้ฝึก/);
  assert.doesNotMatch(read(root, "2026-11-29", "manifest.csv"), /ไม่ใช้ฝึก/);
  assert.equal(ds.takes[0].meta.train, false);
});

test("window strength compares the window's peak with the still level", () => {
  const t = Array.from({ length: 100 }, (_, i) => i / 10);
  const motion = t.map((x) => (x >= 4 && x < 5 ? 6 : 2));
  assert.equal(Core.windowStrength(t, motion, 3.5, 5.5), 3);
  assert.equal(Core.windowStrength(t, motion, 7, 8), 1);
  assert.equal(Core.windowStrength(t, motion, null, null), null);
});

test("the change view removes each subcarrier's usual level", () => {
  const t = Array.from({ length: 100 }, (_, i) => i / 100);
  const amp = t.map((x) => [10, x >= 0.5 && x < 0.7 ? 30 : 20]);
  const d = Core.deviation({ t, amp });
  assert.equal(d[20][0], 0);
  assert.equal(d[20][1], 0);
  // 20 of the 25 samples averaged around t=0.60 are high: +8 over the usual level.
  assert.equal(d[60][1], 8);
});

test("a re-export does not stack the edited suffix", () => {
  const when = new Date(2026, 11, 1, 20, 6, 5);
  assert.equal(Core.exportName("p01", when), "p01_edited_20261201-200605");
  assert.equal(
    Core.exportName("p01_edited_20261130-101010_edited_20261201-000000", when),
    "p01_edited_20261201-200605",
  );
  assert.equal(Core.exportName("", when), "dataset_edited_20261201-200605");
});

test("the export summary lists every change with old and new values", async () => {
  const ds = await Core.scanDataset(dirHandle(makeDataset()));
  const summary = Core.summarize(
    ds,
    new Map([
      [ds.takes[0].path, { start: 2, end: 4, train: false }],
      [ds.takes[1].path, { start: 3.5, end: 3.75, train: true }],
    ]),
  );
  assert.deepEqual(summary.counts, {
    total: 2,
    window: 1,
    excluded: 1,
    included: 0,
    confirmed: 1,
    unreviewed: 0,
  });
  assert.deepEqual(summary.rows[0], {
    name: "a_p01_fall_01",
    activity: "ล้มไปข้างหน้า",
    before: "3.5 - 3.75",
    after: "2 - 4",
    what: "แก้กรอบ, ไม่ใช้ฝึก",
  });
  assert.equal(summary.rows[1].what, "ยืนยันค่าเดิม");
});

test("a draft brings unsaved changes back after reopening", async () => {
  const root = makeDataset();
  const ds = await Core.scanDataset(dirHandle(root));
  const change = { start: 2, end: 4, train: false };
  const draft = Core.makeDraft(ds, new Map([[ds.takes[0].path, change]]));
  const again = await Core.scanDataset(dirHandle(root));

  const back = Core.restoreDraft(again, JSON.parse(JSON.stringify(draft)));

  assert.deepEqual([...back.pending], [[ds.takes[0].path, change]]);
  assert.deepEqual(back.orphans, []);
  assert.deepEqual(back.changed, []);
});

test("a draft keeps entries of missing files and reports files edited elsewhere", async () => {
  const root = makeDataset();
  const vol = path.join(root, "2026-11-29", "p01");
  const ds = await Core.scanDataset(dirHandle(root));
  const change = { start: 2, end: 4, train: true };
  const draft = Core.makeDraft(ds, new Map(ds.takes.map((t) => [t.path, change])));
  fs.writeFileSync(path.join(vol, "a_p01_fall_01.json"), takeJson("a_p01_fall_01", { start: 1 }));
  fs.rmSync(path.join(vol, "a_p01_fall_02.json"));

  const back = Core.restoreDraft(await Core.scanDataset(dirHandle(root)), draft);

  assert.deepEqual([...back.pending.keys()], [ds.takes[0].path]);
  assert.deepEqual(back.changed, [ds.takes[0].path]);
  assert.deepEqual(back.orphans, [draft[1]]);
});

test("a draft whose JSON was already written is kept, so the tables can be saved again", async () => {
  const root = makeDataset();
  const vol = path.join(root, "2026-11-29", "p01");
  const ds = await Core.scanDataset(dirHandle(root));
  const change = { start: 2, end: 4, train: true };
  const draft = Core.makeDraft(ds, new Map([[ds.takes[0].path, change]]));
  // The page was closed after the JSON was written and before labels.csv.
  const file = path.join(vol, "a_p01_fall_01.json");
  fs.writeFileSync(file, Core.editTakeJson(read(file), change));

  const back = Core.restoreDraft(await Core.scanDataset(dirHandle(root)), draft);

  assert.equal(back.pending.size, 1);
  assert.deepEqual(back.changed, []);
});

test("background subtraction removes the baseline's median from each subcarrier", () => {
  const empty = { amp: [[10, 30], [12, 31], [100, 32]] };
  const level = Core.medianLevel(empty);
  assert.deepEqual(level, [12, 31]);
  assert.deepEqual(Core.subtractLevel([[12, 40], [2, 31]], level), [[0, 9], [-10, 0]]);
});

test("a take's baseline is found by the path stored in its JSON", () => {
  const take = (p, file, baseline_file = null) => ({ path: p, meta: { file, baseline_file } });
  const b1 = take("a/p01/base.json", "s/p01/base.bin");
  const b2 = take("b/p01/base.json", "s/p01/base.bin");
  const fall = take("b/p01/fall.json", "s/p01/fall.bin", "s/p01/base.bin");
  const ds = { takes: [b1, b2, fall] };
  // With two copies under one root, the one beside the take wins.
  assert.equal(Core.findBaseline(ds, fall), b2);
  assert.equal(Core.findBaseline(ds, b1), null);
  assert.equal(Core.findBaseline({ takes: [fall] }, fall), null);
});
