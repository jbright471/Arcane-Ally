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
  onStartEncounter: (id: number) => void;
}

export function EncounterBuilderModal({ open, onClose, onStartEncounter }: EncounterBuilderProps) {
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
  const readAttempt = useRef(0);

  function clearImport() {
    readAttempt.current++;
    setImportText(null);
    setPackName('');
    setImportError('');
  }

  useEffect(() => {
    if (open) fetchEncounters();
    else clearImport();
  }, [open]);

  const fetchEncounters = async () => {
    const res = await fetch('/api/encounters');
    const data = await res.json();
    setEncounters(Array.isArray(data) ? data : []);
  };

  const addMonster = () => {
    if (!monsterForm.name) return;
    setNewEncounter(prev => ({ ...prev, monsters: [...prev.monsters, { ...monsterForm }] }));
    setMonsterForm(EMPTY_MONSTER);
  };

  const removeMonster = (idx: number) => {
    setNewEncounter(prev => ({ ...prev, monsters: prev.monsters.filter((_, i) => i !== idx) }));
  };

  const handleSave = async () => {
    if (!newEncounter.name || newEncounter.monsters.length === 0) return;
    const res = await fetch('/api/encounters', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newEncounter)
    });
    if (res.ok) {
      setIsCreating(false);
      setNewEncounter({ name: '', monsters: [], difficulty: '', environment_json: [] });
      fetchEncounters();
      toast.success('Encounter saved');
    }
  };

  const handleDuplicate = async (id: number) => {
    try {
      const res = await fetch(`/api/encounters/${id}/duplicate`, { method: 'POST' });
      if (res.ok) {
        toast.success('Encounter duplicated');
        fetchEncounters();
      }
    } catch (err) {
      toast.error('Failed to duplicate encounter');
    }
  };

  const handleExport = async (enc: Encounter) => {
    try {
      await downloadAuthenticatedApiFile(`/api/encounters/${enc.id}/export`, `encounter_${enc.id}.json`);
    } catch {
      toast.error('Failed to export encounter');
    }
  };

  const handleDelete = async (id: number) => {
    await fetch(`/api/encounters/${id}`, { method: 'DELETE' });
    fetchEncounters();
  };

  const handleCopy = (enc: Encounter) => {
    navigator.clipboard.writeText(JSON.stringify({ name: enc.name, monsters: enc.monsters }, null, 2));
    toast.success(`"${enc.name}" copied to clipboard.`);
  };

  function reviewImport(text: string) {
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
        && Number.isFinite(m.hp) && Number.isFinite(m.ac) && (m.count == null || Number.isInteger(m.count)))) {
      setImportError('Include a name and a monsters array with a name, numeric HP and AC for each monster.');
      return;
    }
    if (data.maps || data.notes || data.automation_presets) {
      setPackName(data.name);
      return;
    }
    const hazards = data.environment_json ?? [];
    if (!Array.isArray(hazards) || !hazards.every(h => typeof h?.name === 'string')) {
      setImportError('Environment hazards must be a list of named entries.');
      return;
    }
    setNewEncounter({
      name: data.name,
      monsters: data.monsters.map((m: Monster) => ({ ...m, count: m.count ?? 1 })),
      difficulty: typeof data.difficulty === 'string' ? data.difficulty : '',
      environment_json: hazards,
    });
    clearImport();
    setIsCreating(true);
    toast.success('Encounter pasted — review and save.');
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
      setImportError('Could not confirm the import. Check the library before retrying.');
    } finally {
      setImporting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={v => !v && !importing && onClose()}>
      <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col gap-0 p-0">
        <DialogHeader className="p-4 border-b border-border shrink-0">
          <DialogTitle className="font-display flex items-center gap-2">
            <Swords className="h-5 w-5 text-primary" /> Encounter Library
          </DialogTitle>
          <DialogDescription className="sr-only">Create, review or import an encounter.</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 overflow-y-auto">
          <div className="p-4">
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
                      onChange={event => { setImportText(event.target.value); setImportError(''); }}
                    />
                  </div>
                )}
                {importError && <p role="alert" className="text-sm text-destructive">{importError}</p>}
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="outline" disabled={importing} onClick={clearImport}>Cancel</Button>
                  {packName ? (
                    <>
                      <Button variant="outline" disabled={importing} onClick={() => { setPackName(''); setImportError(''); }}>Edit JSON</Button>
                      <Button disabled={importing} onClick={importPack}>{importing ? 'Importing…' : 'Import prep pack'}</Button>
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
                  <div className="grid grid-cols-12 gap-2 items-end">
                    <div className="col-span-5">
                      <Input placeholder="Name" value={monsterForm.name} onChange={e => setMonsterForm({ ...monsterForm, name: e.target.value })} className="text-xs h-8" />
                    </div>
                    <div className="col-span-2">
                      <Input type="number" placeholder="HP" value={monsterForm.hp} onChange={e => setMonsterForm({ ...monsterForm, hp: parseInt(e.target.value) || 20 })} className="text-xs h-8" />
                    </div>
                    <div className="col-span-2">
                      <Input type="number" placeholder="AC" value={monsterForm.ac} onChange={e => setMonsterForm({ ...monsterForm, ac: parseInt(e.target.value) || 12 })} className="text-xs h-8" />
                    </div>
                    <div className="col-span-2">
                      <Input type="number" placeholder="Qty" value={monsterForm.count} onChange={e => setMonsterForm({ ...monsterForm, count: parseInt(e.target.value) || 1 })} className="text-xs h-8" />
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
                  <Button variant="outline" onClick={() => setIsCreating(false)} className="flex-1">
                    <ArrowLeft className="h-4 w-4 mr-2" /> Back
                  </Button>
                  <Button
                    onClick={handleSave}
                    disabled={!newEncounter.name || newEncounter.monsters.length === 0}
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
                    <ClipboardPaste className="h-4 w-4" /> Import Pack
                  </button>
                </div>

                {encounters.length === 0 ? (
                  <div className="text-center py-10 text-muted-foreground italic opacity-40 text-sm">
                    No encounters saved yet.
                  </div>
                ) : (
                  encounters.map(enc => (
                    <div
                      key={enc.id}
                      className="bg-secondary/20 border border-border rounded-lg p-4 flex items-center justify-between hover:border-primary/30 transition-colors"
                    >
                      <div>
                        <h4 className="font-display text-base font-bold text-foreground">{enc.name}</h4>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {(enc.monsters || []).map(m => `${m.count}x ${m.name}`).join(', ')}
                        </p>
                      </div>
                      <div className="flex gap-2 shrink-0">
                        <Button
                          size="sm"
                          onClick={() => { onStartEncounter(enc.id); onClose(); }}
                          className="font-display text-xs"
                        >
                          <Play className="h-3 w-3 mr-1" /> Start
                        </Button>
                        <Button size="icon" variant="ghost" className="h-9 w-9 text-muted-foreground" onClick={() => handleCopy(enc)} title="Copy JSON text">
                          <Copy className="h-4 w-4" />
                        </Button>
                        <Button size="sm" variant="ghost" className="h-9 text-xs text-muted-foreground px-2" onClick={() => handleDuplicate(enc.id)} title="Duplicate">
                          Dup
                        </Button>
                        <Button size="sm" variant="ghost" className="h-9 text-xs text-muted-foreground px-2" onClick={() => handleExport(enc)} title="Download JSON">
                          Export
                        </Button>
                        <Button size="icon" variant="ghost" className="h-9 w-9 text-destructive" onClick={() => handleDelete(enc.id)} title="Delete">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
