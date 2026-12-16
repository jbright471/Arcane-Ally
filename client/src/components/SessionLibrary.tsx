import { useGame } from '../context/GameContext';
import socket from '../socket';
import { EncounterBuilderModal } from './EncounterBuilderModal';

export function SessionLibrary({close,file}: {close:()=>void; file?:File}) {
  const {state} = useGame();
  if (!state.isDm) return null;
  async function start(encounterId:number) {
    if (!state.readiness.dmAuthenticated || !socket.connected) return false;
    const result = await socket.timeout(8000).emitWithAck('start_encounter',{encounterId});
    return result?.success === true;
  }
  return <EncounterBuilderModal open onClose={close} onStartEncounter={start}
    ready={state.readiness.dmAuthenticated} active={!!state.initiativeState?.length} file={file} />;
}
