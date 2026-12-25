// Exercise the real module entry point and its JSON downloads without a
// network connection. The tiny DOM double only implements the calls used here.
// Visual layout and browser navigation still need a check on the deployed site.
import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {resolveObjectURL} from "node:buffer";

const html = readFileSync("docs/index.html", "utf8");
const views = [...html.matchAll(/data-view="(\w+)"/g)].map(m => m[1]);
assert.equal(views.length, 6);
let serial = 0;
async function load(query) {
  const downloads = [];
  function element() {
    const children = [];
    const add = () => { const cell = element(); children.push(cell); return cell; };
    return {
      hidden:true, children, dataset:{}, href:"", style:{setProperty(){}}, nextElementSibling:{},
      setAttribute(k,v){ this[k] = String(v); }, append(child){children.push(child);},
      replaceChildren(){children.length = 0;}, insertRow:add, insertCell:add, createTHead:add, createTBody:add, remove(){},
      querySelector(){return children[0] ?? add();},
      click(){if (this.download) downloads.push(resolveObjectURL(this.href));}
    };
  }
  const ids = new Map([...html.matchAll(/\sid="([^"]+)"/g)].map(m => [m[1],element()]));
  const byId = id => {assert.ok(ids.has(id), "Unknown element " + id);return ids.get(id);};
  const exports = [...html.matchAll(/class="export" id="([^"]+)"/g)].map(m => byId(m[1]));
  const buttons = {};
  for (const field of ["jobs", "digits", "clause", "setting", "mode", "batch", "unknown"]) {
    buttons[field] = [...html.matchAll(new RegExp('data-' + field + '="([^"]+)"(?: value="([^"]+)")?', "g"))]
      .map(m => Object.assign(element(), {dataset:{[field]:m[1]}, value:m[2]}));
  }
  globalThis.document = {
    getElementById:byId, body:element(), createElement:element, querySelector:element,
    querySelectorAll(selector) {
      if (selector === ".export") return exports;
      return buttons[selector.match(/data-(\w+)/)?.[1]] || [];
    }
  };
  globalThis.location = {search:"?" + query};
  globalThis.history = {replaceState(_a, _b, url){location.search = url;}};
  await import("../docs/app.js?unit=" + (++serial));
  const download = async id => {
    assert.ok(!byId(id).disabled);
    byId(id).onclick();
    return JSON.parse(await downloads.pop().text());
  };
  return {byId, buttons, exports, download};
}

for (const bad of ["example=runs&run_id=run-02&log=run-01", "example=sumo&outcomes=LLLWWW&cutoff=10",
  "example=eleven&successes=11&timeouts=20", "timeouts=10&deadline=110", "example=joint&digits=3",
  "example=joint&mode=80&n=1999", "example=joint&mode=80&n=1000&digits=2", "example=joint&mode=80&mode=100",
  "example=joint&mode=advanced&unknown=4&digits=1", "example=joint&mode=advanced&unknown=3&unknown=4",
  "example=joint&mode=advanced&unknown=2","example=joint&unknown=3","example=joint&mode=80&unknown=3",
  "example=roster&deadine=100", "example=joint&n=1999&n=2000"]) {
  const {byId, exports} = await load(bad);
  assert.equal(byId("link-error").hidden,false);
  assert.match(byId("link-warning").textContent,/No ranking/);
  assert.ok(views.every(k=>byId(k).hidden));
  assert.equal(exports.length,6);
  assert.ok(exports.every(b=>b.disabled));
  assert.equal(location.search, "?" + bad);
}
{
  const {byId, download} = await load("example=runs&run=run-02&log=run-01");
  assert.equal(byId("run-verdict").textContent,"Withheld");
  assert.equal((await download("run-export")).audit,null);
  byId("match-run").onclick();
  assert.equal(byId("run-verdict").textContent,"Contradicted");
  assert.equal((await download("run-export")).audit.rank,"B");
}
{
  const {byId, buttons} = await load("example=roster&source=register&timeouts=20&deadline=110");
  assert.ok(byId("roster-export").disabled);
  buttons.setting.find(b => b.value === "105").onclick();
  assert.equal(byId("roster-verdict").textContent,"Withheld");
  buttons.setting.find(b => b.value === "100").onclick();
  assert.equal(byId("roster-verdict").textContent,"Contradicted");
}
{
  const {download} = await load("example=eleven&successes=5");
  const r = await download("mix-export");
  assert.deepEqual([r.a.loggedCompletions,r.a.recoveredOnTime,r.a.recoveredMisses,r.a.confirmedTimeouts],[80,5,6,0]);
  assert.equal(r.a.timeouts,undefined);
  assert.equal(r.a.completed,undefined);
  assert.equal(r.a.unknown,9);
}
{
  const {byId,buttons,download} = await load("example=joint&n=1999&digits=1");
  assert.equal(byId("joint-total").textContent,"0 / 16");
  assert.equal((await download("joint-export")).witness,null);
  buttons.jobs.find(b=>b.dataset.jobs === "2000").onclick();
  assert.equal(byId("joint-total").textContent,"2 / 16");
  const evidence = await download("joint-export");
  assert.deepEqual(evidence.witness,[2000,1999]);
  assert.equal(new URL(evidence.replay).search,location.search);
  buttons.clause.find(b=>b.dataset.clause==="ranking").onclick();
  assert.equal(byId("joint-total").textContent,"5 / 16");
  assert.equal((await download("joint-export")).counts.joint,2);
  byId("joint-n").value = "0";
  byId("joint-n").oninput();
  assert.ok(byId("joint-results").hidden && byId("joint-export").disabled);
  buttons.jobs[0].onclick();
  assert.ok(!byId("joint-results").hidden && !byId("joint-export").disabled);
}
for (const n of [1000,3000]) {
  const query = "example=joint&mode=80&n=" + n;
  const {byId,buttons,download} = await load(query);
  const grid = byId("joint-grid");
  const select = (key, value) => buttons[key].find(b => b.dataset[key] === String(value)).onclick();
  assert.equal(location.search, "?" + query);
  assert.ok(byId("joint-near").hidden && byId("joint-precision").hidden && !byId("joint-batch").hidden);
  assert.equal(byId("joint-bounds").textContent,"79.9–80.0%");
  assert.equal(byId("joint-logged").textContent,n===1000?"799/999 → 80.0%":"2,397/2,997 → 80.0%");
  assert.equal(byId("joint-total").textContent,n===1000?"0 / 4":"3 / 64");
  assert.equal(grid.children[1].children.length,n===1000?2:8);
  assert.match(byId("joint-action").textContent,n===1000 ? /Revise/ : /Check the missing/);
  assert.equal(new URL((await download("joint-export")).replay).search,location.search);
  select("batch",3000);
  assert.match(byId("joint-pairs").textContent,/1 of 16 distinct count pairs.*3 of 64 assignments/);
  assert.equal(grid.children.length,2);
  assert.equal(grid.children[1].children.length,8);
  assert.match(byId("joint-detail-result").textContent,/A leads.*fits/);
  grid.children[1].children[0].children[1].children[0].onclick();
  assert.match(byId("joint-detail-result").textContent,/Tie.*fails/);
  select("clause","rate_b");
  assert.equal(byId("joint-total").textContent,"32 / 64");
  select("clause","ranking");
  assert.equal(byId("joint-total").textContent,"22 / 64");
  assert.deepEqual((await download("joint-export")).witness,[2400,2399]);
  select("mode",100);
  assert.equal(location.search,"?example=joint&n=1999&digits=1");
  assert.ok(byId("joint-evidence").hidden && !byId("joint-near").hidden);
  select("digits",2);
  select("mode",80);
  assert.equal(location.search,"?example=joint&mode=80&n=3000");
  select("clause","joint");
  select("batch",1000);
  assert.equal(byId("joint-total").textContent,"0 / 4");
  assert.equal((await download("joint-export")).witness,null);
  select("mode",100);
  assert.equal(location.search,"?example=joint&n=1999&digits=2");
}
for (const u of [3,4]) {
  const query = "example=joint&mode=advanced&unknown=" + u;
  const {byId,buttons,download} = await load(query);
  const grid = byId("joint-grid");
  const select = (key, value) => buttons[key].find(b => b.dataset[key] === String(value)).onclick();
  assert.equal(location.search,"?"+query);
  assert.ok(!byId("joint-advanced").hidden && byId("joint-precision").hidden && byId("joint-batch").hidden);
  assert.equal(grid.children[1].children.length,u+1);
  assert.equal(grid.children[1].children[0].children.length,9);
  assert.equal(byId("joint-total").textContent,u===3 ? "0 / 1,024" : "7 / 2,048");
  assert.match(byId("joint-extreme").textContent,u===3?/7,997\/10,000 < 2,400\/3,001/:/7,998\/10,000 > 2,400\/3,001/);
  assert.match(byId("joint-detail-result").textContent,u===3?/B leads.*fails/:/A leads.*fits/);
  assert.match(byId("joint-action").textContent,u===3?/Revise/:/Check the missing/);
  assert.match(byId("joint-weight").textContent,/^7 assignments/);
  const report = await download("joint-export");
  assert.equal(new URL(report.replay).search,location.search);
  assert.equal(report.nextStep,byId("joint-next").textContent);
  select("clause","rate_b");
  assert.equal(byId("joint-total").textContent,u===3 ? "64 / 1,024" : "128 / 2,048");
  select("clause","joint");
  select("unknown",4);
  assert.deepEqual((await download("joint-export")).witness,[7998,2400]);
  grid.children[1].children[4].children[8].children[0].onclick();
  assert.match(byId("joint-detail-result").textContent,/B leads.*fails/);
  assert.match(byId("joint-weight").textContent,/^1 assignment gives/);
  select("unknown",3);
  assert.equal((await download("joint-export")).witness,null);
  select("mode",80);
  assert.equal(location.search,"?example=joint&mode=80&n=1000");
  assert.ok(byId("joint-proof").hidden && byId("joint-weight").hidden);
  select("mode",100);
  byId("joint-n").value = "";
  byId("joint-n").oninput();
  assert.ok(byId("joint-export").disabled);
  select("mode","advanced");
  assert.equal(byId("joint-export").disabled,false);
  assert.equal(location.search,"?example=joint&mode=advanced&unknown=3");
  assert.equal((await download("joint-export")).action,"revise");
}
for (const key of ["document","location","history"]) delete globalThis[key];
console.log("Replay page checks passed for routing, repairs, matrix controls, decisions and JSON downloads.");
