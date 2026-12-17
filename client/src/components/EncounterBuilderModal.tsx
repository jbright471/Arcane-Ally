import { useManualCopy } from './ManualCopy';
import { useState, useEffect, useRef } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Textarea } from './ui/textarea';
import { Swords, Plus, Trash2, ArrowLeft, Play, Copy, ClipboardPaste } from 'lucide-react';
import { toast } from 'sonner';
import { downloadAuthenticatedApiFile } from '../lib/apiCredentialBoundary';

interface Monster {
  name: string;
  hp: number;
  ac: number;
  initiative_mod: number;
  count: number;
}

interface Encounter {
  id: number;
  name: string;
  monsters: Monster[];
  difficulty?: string;
  tags?: string[];
  environment_json?: any[];
  maps_json?: any[];
  notes_json?: any[];
  automation_presets_json?: any[];
}

const EMPTY_MONSTER: Monster = { name: '', hp: 20, ac: 12, initiative_mod: 0, count: 1 };

interface EncounterBuilderProps {
  open: boolean;
  onClose: () => void;
  onStartEncounter: (id: number) => Promise<boolean>;
  ready?: boolean; active?: boolean; file?: File;
}

export function EncounterBuilderModal({ open, onClose, onStartEncounter, ready = true, active, file }: EncounterBuilderProps) {
  const [encounters, setEncounters] = useState<Encounter[]>([]);
  const [isCreating, setIsCreating] = useState(false);
  const [newEncounter, setNewEncounter] = useState<{ 
    name: string; 
    monsters: Monster[]; 
    difficulty: string; 
    environment_json: any[] 
  }>({ name: '', monsters: [], difficulty: '', environment_json: [] });
  const [monsterForm, setMonsterForm] = useState<Monster>(EMPTY_MONSTER);
  const [importText, setImportText] = useState<string | null>(null);
  const [packName, setPackName] = useState('');
  const [importError, setImportError] = useState('');
  const [importing, setImporting] = useState(false);
  const {copy, fallback} = useManualCopy(open);
  const [summary, setSummary] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const [listState, setListState] = useState<'loading'|'failed'|'ready'>('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const listAttempt = useRef(0);
  const readAttempt = useRef(0);

  function clearImport() {
    readAttempt.current++;
    setUncertain(false);
    setSummary('');
    setImportText(null);
    setPackName('');
    setImportError('');
  }

  useEffect(() => {
    if (open) void fetchEncounters();
    else clearImport();
    return () => { readAttempt.current++; listAttempt.current++; };
  }, [open]);

  useEffect(() => {
    if (!file || !open) return;
    const id = ++readAttempt.current;
    setImportText('');
    file.text().then(text => {
      if (id === readAttempt.current) reviewImport(text);
    }).catch(() => {
      if (id === readAttempt.current) setImportError('Could not read file. Paste JSON below.');
    });
    return () => { readAttempt.current++; };
  }, [file, open]);

  async function fetchEncounters() {
    const id = ++listAttempt.current;
    setListState('loading');
    try {
      const res = await fetch('/api/encounters');
      if (!res.ok) throw Error();
      const data = await res.json();
      if (!Array.isArray(data)) throw Error();
      if (id !== listAttempt.current) return;
      setEncounters(data);
      setListState('ready');
    } catch {
      if (id === listAttempt.current) setListState('failed');
    }
  }

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try { await action(); }
    catch { setError('Could not confirm the change. Check the library or tracker before retrying.'); }
    finally { setBusy(false); }
  }

  function start(enc: Encounter) {
    if (!ready || (active && !confirm('Replace current combat with “' + enc.name + '”?'))) return;
    void run(async () => {
      if (await onStartEncounter(enc.id)) onClose();
      else {
        setError('Could not start this encounter. Check your connection and selection.');
        await fetchEncounters();
      }
    });
  }

  const addMonster = () => {
    if (!monsterForm.name.trim() || !Number.isSafeInteger(monsterForm.count) || monsterForm.count < 1) {
      setError('Enter a name and positive quantity.');
      return;
    }
    setError('');
    setNewEncounter(prev => ({ ...prev, monsters: [...prev.monsters, { ...monsterForm }] }));
    setMonsterForm(EMPTY_MONSTER);
  };

  const removeMonster = (idx: number) => {
    setNewEncounter(prev => ({ ...prev, monsters: prev.monsters.filter((_, i) => i !== idx) }));
  };

  const handleSave = async () => {
    if (!newEncounter.name.trim() || newEncounter.monsters.length === 0) return;
    const res = await fetch('/api/encounters', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newEncounter)
    });
    if (!res.ok) { setError('Save failed. Your draft is still here. Check the name and quantities.'); return; }
    setIsCreating(false);
    setNewEncounter({ name: '', monsters: [], difficulty: '', environment_json: [] });
    await fetchEncounters();
    toast.success('Encounter saved');
  };

  function changeEntry(enc: Encounter, remove: boolean) {
    if (remove && !confirm('Delete “' + enc.name + '” from your library?')) return;
    void run(async () => {
      const res = await fetch('/api/encounters/' + enc.id + (remove ? '' : '/duplicate'),
        {method: remove ? 'DELETE' : 'POST'});
      if (!res.ok) throw Error();
      toast.success(remove ? 'Encounter deleted' : 'Encounter duplicated');
      await fetchEncounters();
    });
  }

  const handleExport = async (enc: Encounter) => {
    try {
      await downloadAuthenticatedApiFile(`/api/encounters/${enc.id}/export`, `encounter_${enc.id}.json`);
    } catch {
      toast.error('Failed to export encounter');
    }
  };

  function handleCopy(enc:Encounter) {
    void copy(JSON.stringify({name:enc.name, monsters:enc.monsters}, null, 2));
  }

  function reviewImport(text: string) {
    setUncertain(false);
    setSummary('');
    setImportText(text);
    setImportError('');
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      setImportError('Enter valid JSON, then review it again.');
      return;
    }
    if (typeof data?.name !== 'string' || !data.name.trim() || !Array.isArray(data.monsters)
      || !data.monsters.every((m: Monster) => typeof m?.name === 'string' && m.name.trim()
        && Number.isFinite(m.hp) && Number.isFinite(m.ac) && (m.count == null || (Number.isSafeInteger(m.count) && m.count > 0)))) {
      setImportError('Include a name and a monsters array with a name, numeric HP and AC, and a positive whole quantity for each monster.');
      return;
    }
    const sections = ['maps', 'notes', 'automation_presets'];
    const counts = [];
    for (const key of sections) {
      const stored = data[key + '_json'];
      if (key in data && stored !== undefined && JSON.stringify(stored) !== JSON.stringify(data[key])) {
        setImportError('Conflicting ' + key + ' fields. Keep only one version.');
        return;
      }
      const list = key in data ? data[key] : stored === undefined ? [] : stored;
      if (!Array.isArray(list)) { setImportError('Check the ' + key + ' list.'); return; }
      counts.push(list.length);
    }
    const hazards = data.environment_json ?? [];
    if (!Array.isArray(hazards) || !hazards.every(h => typeof h?.name === 'string')) {
      setImportError('Environment hazards must be a list of named entries.');
      return;
    }
    if (data.tags !== undefined && !Array.isArray(data.tags)) { setImportError('Check the tags list.'); return; }
    const total = data.monsters.reduce((n:number,m:Monster) => n + (m.count ?? 1),0);
    const difficulty = typeof data.difficulty === 'string' && data.difficulty || 'No difficulty';
    if (sections.some(key => key in data || key+'_json' in data) || 'tags' in data) {
      setSummary([difficulty, total+' creatures', hazards.length+' hazards', counts[0]+' maps',
        counts[1]+' notes', counts[2]+' presets'].join(' · '));
      setPackName(data.name);
      return;
    }
    setNewEncounter({
      name: data.name,
      monsters: data.monsters.map((m: Monster) => ({ ...m, count: m.count ?? 1 })),
      difficulty: typeof data.difficulty === 'string' ? data.difficulty : '',
      environment_json: hazards,
    });
    readAttempt.current++;
    setImportText(null);
    setIsCreating(true);
    toast.success('Review the encounter before saving.');
  }

  async function handlePaste() {
    const attempt = ++readAttempt.current;
    let text = '';
    try {
      text = await navigator.clipboard?.readText?.() ?? '';
    } catch {
      // A blocked clipboard still permits a normal paste into a text field.
    }
    if (attempt !== readAttempt.current) return;
    if (text.trim()) reviewImport(text);
    else setImportText('');
  }

  async function importPack() {
    if (importing || !packName || !importText) return;
    setImporting(true);
    setImportError('');
    try {
      const response = await fetch('/api/prep-packs/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: importText,
      });
      if (!response.ok) {
        setImportError('Import failed. Check the pack and your DM access, then try again.');
        return;
      }
      clearImport();
      toast.success('Prep pack imported.');
      fetchEncounters();
    } catch {
      setUncertain(true);
      setImportError('Could not confirm the import. Check the library before retrying.');
      void fetchEncounters();
    } finally {
      setImporting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={v => !v && !busy && !importing && onClose()}>
      <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col gap-0 p-0">
        <DialogHeader className="p-4 border-b border-border shrink-0">
          <DialogTitle className="font-display flex items-center gap-2">
            <Swords className="h-5 w-5 text-primary" /> Encounter Library
          </DialogTitle>
          <DialogDescription className="sr-only">Create, review or import an encounter.</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 overflow-y-auto">
          <div className="p-4">
            {error && <p role="alert" className="mb-3 text-destructive">{error}</p>}
            {((summary && packName) || (isCreating && importText === null)) && <div className="mb-3 rounded border p-3 text-sm">
              {packName ? summary : [newEncounter.difficulty || 'No difficulty',
                newEncounter.monsters.reduce((n,m)=>n+m.count,0)+' creatures',
                newEncounter.environment_json.length+' hazards', '0 maps', '0 notes', '0 presets'].join(' · ')}
              {encounters.some(e => e.name === (packName || newEncounter.name)) && <p>A matching name exists. This creates a separate copy.</p>}
            </div>}
            <fieldset disabled={busy} className="min-w-0">
            {importText !== null ? (
              <div className="space-y-3">
                {packName ? (
                  <p className="break-words text-sm" role="status">
                    Import <strong>{packName}</strong> as a new encounter in your library?
                  </p>
                ) : (
                  <div className="space-y-2">
                    <Label htmlFor="encounter-json">Encounter or prep pack JSON</Label>
                    <Textarea
                      id="encounter-json" autoFocus rows={7} spellCheck={false}
                      placeholder="Paste JSON here" className="font-mono text-base sm:text-sm"
                      value={importText}
                      onChange={event => { readAttempt.current++; setImportText(event.target.value); setImportError(''); }}
                    />
                  </div>
                )}
                {uncertain && <div className="rounded border p-3 text-sm">
                  {listState === 'loading' ? 'Checking library…' : listState === 'failed'
                    ? <Button onClick={fetchEncounters}>Retry library check</Button>
                    : <p>Library entries named “{packName}” now: {encounters.filter(e=>e.name===packName).length}. Cancel to inspect them.</p>}
                </div>}
                {importError && <p role="alert" className="text-sm text-destructive">{importError}</p>}
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="outline" disabled={importing} onClick={clearImport}>Cancel</Button>
                  {packName ? (
                    <>
                      <Button variant="outline" disabled={importing} onClick={() => { setPackName(''); setUncertain(false); setImportError(''); }}>Edit JSON</Button>
                      <Button disabled={importing || uncertain} onClick={importPack}>{importing ? 'Importing…' : 'Import prep pack'}</Button>
                    </>
                  ) : (
                    <Button disabled={!importText.trim()} onClick={() => reviewImport(importText)}>Review JSON</Button>
                  )}
                </div>
              </div>
            ) : isCreating ? (
              <div className="space-y-5 animate-in fade-in duration-200">
                <div className="space-y-2">
                  <Label className="text-[10px] uppercase tracking-wider text-gold">Encounter Name</Label>
                  <Input
                    value={newEncounter.name}
                    onChange={e => setNewEncounter({ ...newEncounter, name: e.target.value })}
                    placeholder="e.g. Ambush at the Old Oak"
                    className="text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Difficulty</Label>
                    <Input
                      value={newEncounter.difficulty}
                      onChange={e => setNewEncounter({ ...newEncounter, difficulty: e.target.value })}
                      placeholder="e.g. Deadly, Hard"
                      className="text-xs h-8"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Environment / Hazards</Label>
                    <Input
                      value={newEncounter.environment_json.map((h: any) => h.name).join(', ')}
                      onChange={e => {
                        const val = e.target.value;
                        const hazards = val ? val.split(',').map(n => ({ name: n.trim(), type: 'hazard' })) : [];
                        setNewEncounter({ ...newEncounter, environment_json: hazards });
                      }}
                      placeholder="e.g. Poison Gas, Spikes"
                      className="text-xs h-8"
                    />
                  </div>
                </div>

                <div className="bg-secondary/20 border border-border/60 p-4 rounded-lg space-y-3">
                  <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Add Monster</h4>
                  <div className="grid grid-cols-4 sm:grid-cols-12 gap-2 items-end">
                    <div className="col-span-4 sm:col-span-5">
                      <Input placeholder="Name" value={monsterForm.name} onChange={e => setMonsterForm({ ...monsterForm, name: e.target.value })} className="text-xs h-8" />
                    </div>
                    <div className="col-span-1 sm:col-span-2">
                      <Input type="number" placeholder="HP" value={monsterForm.hp} onChange={e => setMonsterForm({ ...monsterForm, hp: parseInt(e.target.value) || 20 })} className="text-xs h-8" />
                    </div>
                    <div className="col-span-1 sm:col-span-2">
                      <Input type="number" placeholder="AC" value={monsterForm.ac} onChange={e => setMonsterForm({ ...monsterForm, ac: parseInt(e.target.value) || 12 })} className="text-xs h-8" />
                    </div>
                    <div className="col-span-1 sm:col-span-2">
                      <Input type="number" min={1} placeholder="Qty" value={monsterForm.count} onChange={e => setMonsterForm({ ...monsterForm, count: Number(e.target.value) })} className="text-xs h-8" />
                    </div>
                    <div className="col-span-1">
                      <Button size="icon" className="h-8 w-8" onClick={addMonster}>
                        <Plus className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    {newEncounter.monsters.map((m, i) => (
                      <div key={i} className="flex items-center justify-between bg-secondary/30 rounded p-2 text-xs">
                        <span className="font-bold">{m.count}x {m.name}</span>
                        <div className="flex items-center gap-3">
                          <span className="text-muted-foreground">HP: {m.hp} | AC: {m.ac}</span>
                          <Button size="icon" variant="ghost" className="h-5 w-5" onClick={() => removeMonster(i)}>
                            <Trash2 className="h-3 w-3 text-destructive" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex gap-3">
                  <Button variant="outline" onClick={() => {setIsCreating(false); setError(''); void fetchEncounters();}} className="flex-1">
                    <ArrowLeft className="h-4 w-4 mr-2" /> Back
                  </Button>
                  <Button
                    onClick={() => run(handleSave)}
                    disabled={!newEncounter.name.trim() || newEncounter.monsters.length === 0}
                    className="flex-1 font-display"
                  >
                    Save Encounter
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex gap-2">
                  <button
                    onClick={() => { clearImport(); setIsCreating(true); }}
                    className="flex-1 border-2 border-dashed border-border rounded-lg p-4 text-muted-foreground hover:text-primary hover:border-primary/50 transition-all font-bold uppercase tracking-widest text-xs"
                  >
                    + Create New Encounter
                  </button>
                  <button
                    onClick={handlePaste}
                    title="Paste encounter or prep pack from clipboard"
                    className="border-2 border-dashed border-border rounded-lg px-4 text-muted-foreground hover:text-primary hover:border-primary/50 transition-all flex items-center gap-1.5 text-xs font-bold"
                  >
                    <ClipboardPaste className="h-4 w-4" /> Paste JSON
                  </button>
                </div>

                <p className="text-xs text-muted-foreground">Copy JSON includes name and monsters only. Export downloads the full encounter.</p>
                {fallback}
                {listState === 'loading' ? <p role="status">Loading library…</p> :
                  listState === 'failed' ? <div role="alert">Could not load encounters. <Button onClick={fetchEncounters}>Retry</Button></div> :
                  encounters.length === 0 ? (
                  <div className="text-center py-10 text-muted-foreground italic opacity-40 text-sm">
                    No encounters saved yet.
                  </div>
                ) : (
                  encounters.map(enc => (
                    <div
                      key={enc.id}
                      className="bg-secondary/20 border border-border rounded-lg p-3 flex flex-wrap gap-3 items-center justify-between break-all hover:border-primary/30 transition-colors"
                    >
                      <div>
                        <h4 className="font-display text-base font-bold text-foreground">{enc.name}</h4>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {(enc.monsters || []).map(m => `${m.count}x ${m.name}`).join(', ')}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1 items-center w-full sm:w-auto">
                        <Button
                          size="sm"
                          disabled={!ready} onClick={() => start(enc)}
                          className="font-display text-xs"
                        >
                          <Play className="h-3 w-3 mr-1" /> Start
                        </Button>
                        <Button size="icon" variant="ghost" className="h-9 w-9 text-muted-foreground" onClick={() => handleCopy(enc)} title="Copy JSON text">
                          <Copy className="h-4 w-4" />
                        </Button>
                        <Button size="sm" variant="ghost" className="h-9 text-xs text-muted-foreground px-2" onClick={() => changeEntry(enc,false)} title="Duplicate">
                          Dup
                        </Button>
                        <Button size="sm" variant="ghost" className="h-9 text-xs text-muted-foreground px-2" onClick={() => handleExport(enc)} title="Download JSON">
                          Export
                        </Button>
                        <Button size="icon" variant="ghost" className="ml-auto sm:ml-4 h-10 w-10 text-destructive" onClick={() => changeEntry(enc,true)} title="Delete">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
            </fieldset>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
