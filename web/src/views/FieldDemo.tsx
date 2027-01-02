import { useEffect, useReducer, useState } from 'react';
import * as I from '../icons.tsx';
import { channel, initial, links, relayOn, states, transition, wardOn, type Action, type Link } from './fieldModel.ts';
import './field.css';

const tasks = ['Mark seen', 'Confirm team', 'Close'];
const power = (mains: boolean, on: boolean) => mains ? 'Mains' : on ? 'On backup' : 'Power off';

export function FieldDemo() {
  const [m, act] = useReducer(transition, undefined, initial);
  const [run, play] = useState(false);
  const [speed, setSpeed] = useState(750);
  const canStep = transition(m, { type: 'step' }) !== m;
  useEffect(() => {
    if (!run || !canStep) return;
    const timer = setTimeout(() => act({ type: 'step' }), speed);
    return () => clearTimeout(timer);
  }, [run, canStep, speed, m]);
  function start(action: Action) {
    act(action);
    play(true);
  }
  const { up, homes } = m;
  const waiting = homes.filter(c => c.phone === 1 || c.relay === 2 || c.desk > c.relay || c.phone < c.relay || c.received < c.phone || c.poll).length;
  const rows = homes.filter(c => c.desk).length;
  const echo = homes.filter(c => c.received >= 4 && c.received === c.desk).length;
  const status = canStep ? (run ? 'Running' : 'Paused') : waiting ? 'Waiting for link' :
    homes.some(c => c.desk === 3) ? 'Awaiting officer' : rows ? 'Round trip complete' : 'Ready';
  const line = (lane: 'access' | 'air' | 'usb', enabled: boolean, i = m.active) =>
    <span className={'fd-line' + (!enabled ? ' cut' : '')}>
      {enabled && m.lane === lane && m.active === i && <i key={m.serial} className={m.reverse ? 'back' : ''}
        style={{ animationDuration: speed + 'ms' }}/>}
    </span>;
  return <section className="field-demo" aria-label="Virtual neighbourhood network">
    <div className="fd-tools">
      <div><strong>Offline SOS · production design</strong><small>Virtual neighbourhood · no internet required after loading</small></div>
      <button className="fd-primary" onClick={() => start({ type: 'all' })}><I.PlayIcon/> Send all four</button>
      <button onClick={() => play(!run)} disabled={!canStep && !run}>{run ? 'Pause' : 'Resume'}</button>
      <button onClick={() => { play(false); act({ type: 'step' }); }} disabled={!canStep}>Step</button>
      <select aria-label="Playback speed" value={speed} onChange={e => setSpeed(Number(e.target.value))}>
        <option value={1500}>0.5×</option><option value={750}>1×</option><option value={250}>3×</option>
      </select>
      <button onClick={() => { play(false); act({ type: 'reset' }); }}><I.ArrowClockwiseIcon/> Reset</button>
    </div>
    <div className="fd-homes">
      {homes.map((c, i) => {
        const via = channel(m,c);
        const Icon = (via ?? c.via) === 'ble' ? I.BluetoothIcon : I.WifiHighIcon;
        return <div key={i} className={'fd-home ' + (m.active === i ? 'focused' : '')}>
          <div className="fd-pair"><b><I.HouseIcon/> House {i + 1}</b>
            <button className={via === 'ble' ? 'ble' : ''} aria-label={'Switch access for House ' + (i+1)}
              onClick={() => act({ type:'access', i })}><Icon/>{via ? via === 'wifi' ? 'Wi-Fi' : 'BLE' : 'Offline'}</button></div>
          <div className="fd-pair"><span><I.DeviceMobileIcon/> {states[c.phone]}</span>
            <button className="fd-send" disabled={c.phone === 6} onClick={() => start({ type: 'send', i })}>{c.phone ? 'Retry' : 'SOS'}</button></div>
          <small>{via && via !== c.via ? 'Fallback from ' + links[c.via] : 'Ticket H0' + (i+1) + ' · ' + (via ? 'in range' : 'waiting')}</small>
          {line('access',!!via,i)}
        </div>;
      })}
    </div>
    <div className="fd-bus">All four homes ↔ shared local access &nbsp; · &nbsp; Wi-Fi and BLE available together</div>
    <div className="fd-network">
      <div className={'fd-box ' + (!relayOn(m) ? 'offline' : '')}>
        <div className="fd-pair"><b><I.RadioTowerIcon/> Neighbourhood relay</b><small>{power(up.mains,relayOn(m))}</small></div>
        <div className="fd-services">
          <span className={!up.wifi || !relayOn(m) ? 'offline' : ''}><I.WifiHighIcon/> Wi-Fi access point</span>
          <span className={!up.ble || !relayOn(m) ? 'offline' : 'ble'}><I.BluetoothIcon/> BLE service</span>
        </div>
        <b><I.QueueIcon/> Store and forward · {homes.filter(c => c.relay === 2).length} pending</b>
        {homes.map((c,i) => <div key={i} className={'fd-record '+(m.active===i?'current':'')}>
          <code>H0{i+1}</code><strong>{c.inbound ? 'Forwarding' : c.reply ? 'Awaiting reply' : states[c.relay]}</strong>
          <small>{c.attempts} polls</small></div>)}
      </div>
      <div className="fd-radio">
        <I.BroadcastIcon size={32}/><b>LoRa</b>
        {line('air',up.air && relayOn(m) && wardOn(m))}
        <small>{!up.air ? 'Link down' : !relayOn(m) || !wardOn(m) ? 'No power' : 'SOS ↔ reply'}</small>
        <small>USB</small>{line('usb',up.usb && wardOn(m))}
        {!up.usb && <small>Disconnected</small>}
      </div>
      <div className={'fd-box '+(!wardOn(m)?'offline':'')}>
        <div className="fd-pair"><b><I.WardIcon/> Ward gateway</b><small>{power(up.mains,wardOn(m))}</small></div>
        <div className="fd-services"><span><I.RadioReceiverIcon/> LoRa receiver</span><span><I.DatabaseIcon/> Local database · {rows} saved</span></div>
        <b><I.OperatorIcon/> Officer desk · {echo} acknowledgements echoed</b>
        {homes.map((c,i) => <div key={i} className={'fd-record '+(m.active===i?'current':'')}>
          <code>H0{i+1}</code><strong>{states[c.desk]}</strong>
          {c.desk >= 3 && c.desk < 6 ? <button disabled={!wardOn(m)} onClick={() => start({type:'officer',i})}>{tasks[c.desk-3]}</button> :
            <small>{c.desk ? 'Ended' : 'No record'}</small>}</div>)}
      </div>
    </div>
    <div className="fd-live" aria-live="polite"><b>{status}</b><span>{m.log[0] ?? 'Try switching LoRa off, sending all four, then restoring the link.'}</span></div>
    <div className="fd-switches">
      {(Object.keys(links) as Link[]).map(k=><label key={k}><input type="checkbox" checked={up[k]} onChange={()=>act({type:'toggle',link:k})}/>{links[k]}</label>)}
      <label><input type="checkbox" checked={m.auto} onChange={()=>act({type:'auto'})}/>Auto officer</label>
      <label><input type="checkbox" checked={m.drop} onChange={()=>act({type:'drop'})}/>Lose next receipt</label>
    </div>
    <details><summary>Delivery evidence and event log</summary>
      {homes.map((c,i)=><p key={i}>H0{i+1} · Phone {states[c.phone]} · Relay {states[c.relay]} · Desk {states[c.desk]} · Echo at ward {states[c.received]}</p>)}
      <ol>{m.log.map(entry=><li key={entry}>{entry}</li>)}</ol>
    </details>
    <small>Tap a house’s connection to change its preference. All four phones here support both services.
      The bench relay still switches modes manually. Storage, power, timing and radio delivery are simulated.
      An echo confirms display only. Reset or reload clears this exercise.</small>
  </section>;
}
