import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AccessLinks } from './AccessLinks';
import { CombatReportModal } from './CombatReportModal';
import { EncounterBuilderModal } from './EncounterBuilderModal';
import { toast } from 'sonner';

const session = vi.hoisted(()=>({isDm:true, dmToken:'fixture', characters:[]}));
vi.mock('../context/GameContext',()=>({useGame:()=>({state:session})}));
vi.mock('sonner',()=>({toast:{success:vi.fn(),error:vi.fn()}}));
afterEach(()=>{
  session.isDm=true;
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});
function clipboard(writeText:()=>Promise<void>) {
  vi.stubGlobal('navigator',Object.assign(Object.create(window.navigator),{clipboard:{writeText}}));
}
const click=(name:string)=>fireEvent.click(screen.getByRole('button',{name}));
const entry={id:7,name:'Forest',monsters:[{name:'Scout',hp:10,ac:11,count:1}]};
const list=()=>Response.json([entry]);

it('waits for the selected start and keeps the picker open on failure',async()=>{
  vi.stubGlobal('fetch',vi.fn(async()=>list()));
  const close=vi.fn();
  const start=vi.fn(async()=>false);
  render(<EncounterBuilderModal open onClose={close} onStartEncounter={start} />);
  await screen.findByText('Forest');
  click('Start');
  click('Start');
  expect(await screen.findByRole('alert')).toBeVisible();
  expect(start).toHaveBeenCalledExactlyOnceWith(7);
  expect(close).not.toHaveBeenCalled();
  start.mockResolvedValueOnce(true);
  click('Start');
  await waitFor(()=>expect(close).toHaveBeenCalledTimes(1));
});

it('keeps the draft when saving fails and ignores a second submission',async()=>{
  const request=vi.fn(async(_url:string,init?:RequestInit)=>init?.method ? new Response(null,{status:500}):list());
  vi.stubGlobal('fetch',request);
  vi.stubGlobal('navigator',Object.assign(Object.create(window.navigator),{clipboard:{readText:async()=>JSON.stringify(entry)}}));
  render(<EncounterBuilderModal open onClose={vi.fn()} onStartEncounter={vi.fn()} />);
  click('Paste JSON');
  await screen.findByDisplayValue('Forest');
  click('Save Encounter');
  click('Save Encounter');
  expect(await screen.findByRole('alert')).toHaveTextContent('Save failed');
  expect(screen.getByDisplayValue('Forest')).toBeVisible();
  expect(request.mock.calls.filter(([,init])=>init?.method)).toHaveLength(1);
});

it('reports success only after the clipboard resolves and ignores obsolete completions',async()=>{
  vi.stubGlobal('fetch',vi.fn(async()=>list()));
  let finish!:()=>void;
  clipboard(()=>new Promise<void>(resolve=>{finish=resolve}));
  const modal=(open:boolean)=><EncounterBuilderModal open={open} onClose={vi.fn()} onStartEncounter={vi.fn()} />;
  const view=render(modal(true));
  await screen.findByTitle('Copy JSON text');
  click('Copy JSON text');
  expect(toast.success).not.toHaveBeenCalled();
  await act(async()=>finish());
  expect(toast.success).toHaveBeenCalledTimes(1);
  click('Copy JSON text');
  view.rerender(modal(false));
  await act(async()=>finish());
  expect(toast.success).toHaveBeenCalledTimes(1);
});

it('offers exact report text on denial without claiming success',async()=>{
  vi.stubGlobal('fetch',vi.fn(async()=>Response.json({})));
  clipboard(async()=>{throw Error()});
  render(<CombatReportModal open onClose={vi.fn()} data={{report:'**Demo**',events:[],survivors:[],totalRounds:1}}/>);
  click('Copy');
  expect(await screen.findByLabelText('Copy manually')).toHaveValue('**Demo**');
  expect(toast.success).not.toHaveBeenCalled();
});

it.each([undefined,7])('keeps private link retries on one grant and clears it at logout (%s)',async characterId=>{
  const request=vi.fn(async()=>Response.json({grant:{id:2},link:'/demo#fake'}));
  vi.stubGlobal('fetch',request);
  clipboard(async()=>{throw Error()});
  const view=render(<AccessLinks characterId={characterId}/>);
  fireEvent.click(screen.getByTitle(characterId?'Copy companion view URL for player':'Create cast link'));
  await screen.findByText(/copy failed/);
  expect(screen.queryByDisplayValue(/fake/)).toBeNull();
  click('Copy again');
  await screen.findByText(/copy failed/);
  click('Reveal privately');
  expect(screen.getByLabelText('Private link')).toHaveValue(location.origin+'/demo#fake');
  expect(request).toHaveBeenCalledTimes(1);
  session.isDm=false;
  view.rerender(<AccessLinks characterId={characterId}/>);
  expect(screen.queryByLabelText('Private link')).toBeNull();
  expect(screen.queryByText('Manage links')).toBeNull();
});
