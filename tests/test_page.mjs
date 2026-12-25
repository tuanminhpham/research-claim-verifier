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
      insertRow:add, insertCell:add, createTHead:add, createTBody:add, remove(){},
      querySelector(){return children[0] ?? add();},
      click(){if (this.download) downloads.push(resolveObjectURL(this.href));}
    };
  }
  const ids = new Map([...html.matchAll(/\sid="([^"]+)"/g)].map(m => [m[1],element()]));
  const byId = id => {assert.ok(ids.has(id), "Unknown element " + id);return ids.get(id);};
  const exports = [...html.matchAll(/class="export" id="([^"]+)"/g)].map(m => byId(m[1]));
  const buttons = {};
  for (const field of ["jobs", "digits", "clause", "setting"]) {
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
for (const key of ["document","location","history"]) delete globalThis[key];
console.log("Replay page checks passed for routing, repairs, matrix controls and JSON downloads.");
