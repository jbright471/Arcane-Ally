import { useEffect, useRef, useState } from 'react';
import { MonitorUp, Smartphone } from 'lucide-react';
import { useGame } from '../context/GameContext';
import { dmFetch } from '../lib/dmFetch';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';

type Grant = { id:number; role:'cast'|'player'; characterId:number|null; encounterId:number|null; createdAt:string };
type Issued = {url:string; id:number};

export function AccessLinks({characterId}:{characterId?:number}) {
  const {state} = useGame();
  if (!state.isDm || !state.dmToken) return null;
  return <Controls key={characterId} characterId={characterId} />;
}

function Controls({characterId}:{characterId?:number}) {
  const {state} = useGame();
  const [open,setOpen] = useState(false);
  const [busy,setBusy] = useState(false);
  const [list,setList] = useState<Grant[]>([]);
  const [issued,setIssued] = useState<Issued>();
  const [reveal,setReveal] = useState(false);
  const [message,setMessage] = useState('');
  const attempt = useRef(0);
  useEffect(() => () => { attempt.current++; }, []);
  const root = '/api/access-grants';
  const describe = (g:Grant) => g.role === 'cast'
    ? 'Cast · ' + (g.encounterId ? 'encounter ' + g.encounterId : 'session')
    : 'Companion · ' + (state.characters.find(c=>Number(c.id)===g.characterId)?.name || 'character #' + g.characterId);

  function close() {
    attempt.current++;
    setIssued(undefined);
    setList([]);
    setMessage('');
    setReveal(false);
    setBusy(false);
    setOpen(false);
  }

  async function copy(link:Issued, id:number) {
    setBusy(true);
    setReveal(false);
    setMessage('Copying…');
    try {
      await navigator.clipboard.writeText(link.url);
      if (id === attempt.current) setMessage('Link copied. Share only with the intended recipient.');
    } catch {
      if (id === attempt.current) setMessage('Link created, copy failed. Retry or reveal it privately.');
    } finally {
      if (id === attempt.current) setBusy(false);
    }
  }

  async function run(action:'list'|'create'|'rotate'|'revoke', grantId?:number) {
    if (busy) return;
    if (grantId && !confirm((action === 'rotate' ? 'Replace' : 'Revoke') + ' link #' + grantId + '? The old link will stop working.')) return;
    const id = ++attempt.current;
    setOpen(true);
    setBusy(true);
    setMessage('Working…');
    setReveal(false);
    try {
      if (action === 'list') {
        const response = await dmFetch(root);
        if (!response.ok) throw Error();
        const grants = await response.json();
        if (id !== attempt.current) return;
        setList(grants);
        setMessage(grants.length ? '' : 'No active links.');
      } else if (action === 'revoke') {
        const response = await dmFetch(root+'/'+grantId,{method:'DELETE'});
        if (!response.ok) throw Error();
        if (id !== attempt.current) return;
        setIssued(undefined);
        setList(old=>old.filter(g=>g.id!==grantId));
        setMessage('Link revoked.');
      } else {
        const path = action === 'rotate' ? grantId+'/rotate' : characterId ? 'player' : 'cast';
        const response = await dmFetch(root+'/'+path,{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({characterId})});
        if (!response.ok) throw Error();
        const data = await response.json();
        if (id !== attempt.current) return;
        const link = {id:data.grant.id,url:window.location.origin+data.link};
        setIssued(link);
        setList([]);
        await copy(link,id);
      }
    } catch {
      if (id === attempt.current) setMessage(action === 'list' ? 'Unable to load links.' : 'Could not confirm change. Check active links before retrying.');
    } finally {
      if (id === attempt.current) setBusy(false);
    }
  }

  return <>
    <Button variant="outline" size="sm" disabled={busy} onClick={()=>run('create')}
      title={characterId ? 'Copy companion view URL for player' : 'Create cast link'}>
      {characterId ? <Smartphone className="h-4 w-4"/> : <><MonitorUp className="h-4 w-4 mr-1"/>Cast Link</>}
    </Button>
    {!characterId && <Button variant="outline" size="sm" onClick={()=>run('list')}>Manage links</Button>}
    <Dialog open={open} onOpenChange={value=>{if(!value) close();}}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{issued ? 'Private link #' + issued.id : 'Access links'}</DialogTitle>
          <DialogDescription>Keep links private. Close this window to hide a new link. Access continues until revoked or replaced.</DialogDescription>
        </DialogHeader>
        <p role="status" className="text-sm">{message}</p>
        {issued && <div className="space-y-3 min-w-0">
          {reveal && <textarea aria-label="Private link" readOnly value={issued.url} onFocus={e=>e.target.select()} className="w-full bg-secondary p-2 text-sm" />}
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={()=>copy(issued,++attempt.current)}>Copy again</Button>
            <Button disabled={busy} variant="outline" onClick={()=>setReveal(!reveal)}>{reveal?'Hide':'Reveal privately'}</Button>
            <Button disabled={busy} variant="destructive" onClick={()=>run('revoke',issued.id)}>Revoke</Button>
          </div>
        </div>}
        {list.map(g=><div key={g.id} className="border-t pt-3 space-y-2 text-sm break-words">
          <p>#{g.id} · {describe(g)}</p><p className="text-xs text-muted-foreground">Created {g.createdAt} UTC</p>
          <div className="flex gap-2">
            <Button disabled={busy} variant="outline" onClick={()=>run('rotate',g.id)}>Replace</Button>
            <Button disabled={busy} variant="destructive" onClick={()=>run('revoke',g.id)}>Revoke</Button>
          </div>
        </div>)}
        <Button variant="outline" onClick={close}>Done</Button>
      </DialogContent>
    </Dialog>
  </>;
}
