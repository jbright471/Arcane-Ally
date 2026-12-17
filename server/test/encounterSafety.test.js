import { it, expect, beforeEach } from 'vitest';
import { createRequire } from 'node:module';
const load = createRequire(import.meta.url);
process.env.DB_PATH = ':memory:';
const db = load('../db');
if (db.name !== ':memory:') throw Error('Requires isolated database');
load('../schema').runMigrations();
const { startEncounter, router } = load('../routes/initiative');
const engine = load('../services/effects-engine');
const packs = load('../routes/prepPacks');
const monster = { name: 'Scout', hp: 7, ac: 12, count: 2 };
const sample = {name:'Tower', monsters:[monster], difficulty:'Hard', tags:['night'],
  environment_json:[{name:'Fog'}], maps_json:[{name:'Road'}], notes_json:[{title:'Gate'}],
  automation_presets_json:[{name:'Mist',trigger_phase:'start_of_turn',effects_json:[]}]};
function request(api, path, body, id) {
  let result;
  const route = api.stack.find(r => r.route?.path === path && r.route.methods[body ? 'post' : 'get']);
  route.route.stack[0].handle({ body, params:{id} }, {
    status(code){this.code=code;return this}, json(value){result=value}, setHeader(){}, send(text){result=JSON.parse(text)}
  });
  return result;
}
const create = body => request(router,'/',body);
const rows = table => db.prepare('SELECT * FROM '+table).all();
const snapshot = () => ['initiative_tracker','automation_presets','combat_sessions','campaign_state'].map(rows);
let a;
beforeEach(()=>{
  a=create(sample);
  startEncounter(a.id,[]);
});
it('preserves the session on stale selection, invalid data and failed insertion',()=>{
  const bad = create(sample);
  db.prepare("UPDATE encounters SET monsters=? WHERE id=?").run(JSON.stringify([monster,null]),bad.id);
  db.exec("UPDATE campaign_state SET value='6' WHERE key='combat_round'");
  for(const id of [99999,bad.id,a.id]){
    if(id===a.id) db.exec("CREATE TEMP TRIGGER fail BEFORE INSERT ON initiative_tracker BEGIN SELECT RAISE(ABORT,'test'); END");
    const before=snapshot();
    try { startEncounter(id,[]); } catch { /* expected rejection */ }
    finally { db.exec('DROP TRIGGER IF EXISTS fail'); }
    expect(snapshot()).toEqual(before);
  }
});
it('replaces scoped presets without touching global presets',()=>{
  db.exec("INSERT INTO automation_presets(name) VALUES ('Global')");
  startEncounter(a.id,[]);
  expect(rows('automation_presets').filter(p=>p.encounter_id)).toHaveLength(1);
  function triggers() {
    engine.processTurnTriggers(db,'start_of_turn',rows('initiative_tracker')[0].id,1,0);
    return engine.getCombatTimeline(db).filter(row=>row.event_type==='automation_trigger');
  }
  expect(triggers()).toHaveLength(1);
  const sessions = rows('combat_sessions').length;
  startEncounter(create({...sample,automation_presets_json:[]}).id,[]);
  expect(triggers()).toHaveLength(0);
  expect(rows('combat_sessions')).toHaveLength(sessions+1);
  expect(rows('automation_presets').map(p=>p.name)).toEqual(['Global']);
  expect(rows('combat_sessions').filter(s=>s.status==='active')).toHaveLength(1);
});
it('round trips full exports and portable aliases without accepting conflicts',()=>{
  const read=id=>request(router,'/:id/export',null,id);
  const clone=body=>request(packs,'/import',body);
  const copy=clone(read(a.id));
  expect(copy.id).not.toBe(a.id);
  expect(read(copy.id)).toMatchObject(sample);
  expect(read(clone({name:'Old',monsters:[monster],notes:sample.notes_json}).id).notes_json).toEqual(sample.notes_json);
  const count=rows('encounters').length;
  expect(clone({...sample,notes:[]}).error).toBeTruthy();
  expect(clone({...sample,automation_presets_json:[{name:'Bad',effects_json:'invalid'}]}).error).toBeTruthy();
  expect(clone({...sample,monsters:[{...monster,count:-1}]}).error).toBeTruthy();
  expect(rows('encounters')).toHaveLength(count);
});
