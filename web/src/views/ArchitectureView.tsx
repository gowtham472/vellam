import { useState } from 'react';
import * as I from '../icons.tsx';
import './architecture.css';

const paths = ['Full system', 'Offline SOS', 'Ward relay', 'Online SOS', 'Flood forecast'];
// Each node belongs to one or more end-to-end traces. Positions are centres in diagram space.
type Node = [number, number, typeof I.HouseIcon, string, string, string, string];
const nodes: Node[] = [
 [145,330,I.DeviceMobileIcon,'Resident phone','English / Tamil','1234','A standard browser opens the local page. The public web app and Android client use separate connected services. No household button is required.'],
 [410,138,I.WifiHighIcon,'Building Wi-Fi','QR or manual join','12','The access point and desk need backup power. Stay connected without internet and open the printed local address if there is no welcome screen.'],
 [675,138,I.KeyIcon,'Phone service','HTTP · LAN 8792','12','A private ticket identifies one fictional house. POST /case checks or sends a request. The internal packet is authenticated on the server. This HTTP drill is unsuitable for real personal data.'],
 [940,138,I.DatabaseIcon,'Local desk','Node.js + SQLite','12','Commit before replying. The device ID and incident number prevent duplicate cases. A saved response proves local storage only. The browser polls for updates and echoes the last state.'],
 [1205,138,I.DashboardIcon,'Local operator','Loopback · 8790','12','Only the local computer exposes operator actions. Review unknown conditions urgently, record confirmed observations and log a mock team acceptance.'],
 [675,330,I.ClockIcon,'Outbound queue','Store and retry','2','Proposed durable queue for a remote ward. Keep each incident until confirmed. Schedule retries fairly and cache returned statuses locally.'],
 [940,330,I.BroadcastIcon,'Shared bridge','LAN or LoRa','2','Use a powered private link if available. Otherwise test a pair of radio transceivers. Phones never transmit LoRa directly. Radio range and capacity remain unverified.'],
 [1205,330,I.HouseIcon,'Remote ward','Verify + commit','2','Verify origin, incident and revision before storing. Send a ward receipt back over the bridge. Agree who controls dispatch during a partition.'],
 [410,522,I.MapTrifoldIcon,'Web + Android','PWA / native client','34','The connected apps request assessments, submit observations and send distress calls. Local phone tickets are independent of cloud incident IDs.'],
 [675,522,I.LayersIcon,'HTTP API','API Gateway · Lambda','34','Validate incoming requests and route them to the TypeScript features for forecasts, reports, alerts, welfare checks, ward activity and distress calls.'],
 [940,522,I.LifebuoyIcon,'SOS triage','P1 → P4','3','Deduplicate incident IDs. Compute rescue priority from observed depth, mobility, urgent needs and people at risk. Priority is independent of a street forecast.'],
 [1205,522,I.UsersThreeIcon,'Ward console','Dispatch + notes','3','The cloud queue moves from open to acknowledged, en route and rescued, or closed. The operator can return a note. Offline reconciliation needs ownership and conflict rules.'],
 [410,714,I.ChatTextIcon,'Fallback routes','SMS / paired radio','3','SMS requires a carrier and provider webhook. For mesh, Android hands off to another app. A legacy gateway queues in SQLite and needs internet to obtain server acceptance.'],
 [675,714,I.ChartBarIcon,'Risk engine','Rules + evidence','4','Combine rainfall, elevation, history, water bodies, tide and reports. Provide reasons for low, watch, high or severe risk. Missing evidence is not proof of safety.'],
 [940,714,I.DatabaseIcon,'DynamoDB','Cloud records','34','Repository adapters store requests, reports and computed results. This cloud database is separate from the local desk’s SQLite file.'],
 [1205,714,I.HandHeartIcon,'Welfare checks','Volunteers + ward','4','Review unanswered prompts with volunteers. A wider Silence Map that separates missed human replies from network outages remains proposed. Silence cannot establish safety.'],
 [145,906,I.MapPinAreaIcon,'Maps + alerts','Street outlook','4','Residents inspect their street, forecast evidence and nearby reports. Cached information can become stale. Follow official warnings.'],
 [410,906,I.LayersIcon,'CloudFront','Shared read path','4','Cache common grid, snapshot and place responses for the web client. Live API requests follow the connected path above.'],
 [675,906,I.ClockIcon,'Scheduled jobs','Grid 1 h · snapshot 3 h','4','Scheduled Lambda jobs invoke the assessment pipeline for shared views and check-in processing. Online jobs are independent of the disconnected desk.'],
 [940,906,I.CloudRainIcon,'Source adapters','Weather + terrain','4','Read Open-Meteo, elevation tiles, Overpass and Chennai reservoir bulletins. Adapters retry transient failures and isolate unavailable providers.'],
 [1205,906,I.CameraIcon,'Local evidence','Reports + history','4','Historical flood records and time-stamped reports inform the engine. The optional online photo assessment can fail without discarding a report.'],
];
type Edge = [string,string,number?,number?,string?,boolean?];
// Paths terminate at the ports on the node edges. Reverse paths carry receipts.
const edges:Edge[]=[
 ['12','M145 288 V158 Q145 138 165 138 H307',145,219,'Join'],
 ['12','M513 138 H572'],['12','M778 138 H837'],['12','M1043 138 H1102',1072,118,'Read',true],
 ['12','M940 96 V44 H64 V288',510,44,'Local receipt · status on refresh'],
 ['2','M895 180 V234 H675 V288',790,234,'Pending cases'],
 ['2','M778 330 H837',807,309,'USB',true],['2','M1043 330 H1102',1072,309,'RF / IP',true],
 ['2','M726 288 V261 H992 V180',863,261,'Verified reply'],
 ['2','M1205 372 V480',1205,426,'Future sync',true],
 ['34','M177 372 V508 Q177 522 191 522 H307',177,439,'Data',true],
 ['34','M513 522 H572',543,502,'API',true],['3','M778 522 H837',807,502,'SOS',true],
 ['3','M1043 522 H1102',1072,502,'Team',true],
 ['3','M107 372 V699 Q107 714 122 714 H307',107,608,'Relay'],
 ['3','M410 672 V616 H617 V564',503,616,'Provider / gateway'],
 ['34','M940 564 V672',940,616,'Save',true],
 ['4','M675 564 V672',675,616,'Assess',true],
 ['4','M778 714 H837',807,695,'Data',true],
 ['4','M1043 714 H1102'],['4','M1205 672 V564',1205,616,'Review'],
 ['4','M675 864 V756',675,811,'Run'],
 ['4','M940 864 V796 H746 V756',859,796,'Context'],
 ['4','M1205 864 V821 H983 V756',1101,821,'Reports'],
 ['4','M608 756 V799 H410 V864',500,799,'Grid + snapshot'],
 ['4','M307 906 H248'],['4','M42 906 H19 V330 H42'],
];
const bands:[number,string,string][]=[
 [70,'12','01   BUILDING NETWORK'],[262,'2','02   WARD LINK · PROPOSED'],
 [454,'3','03   CONNECTED RESPONSE'],[646,'34','04   DATA & CHECK-INS'],[838,'4','05   FORECAST PIPELINE']
];
export default function ArchitectureView(){
 const [trace,setTrace]=useState(0);
 const [selected,pick]=useState(0);
 const [zoom,scale]=useState(1);
 const current=nodes[selected]!;
 const visible=(routes:string)=>trace===0||routes.includes(String(trace));
 return <div className="arch" dir="ltr" lang="en">
  <div className="arch-head"><div><a href="#/how">← How it works</a><h1>System architecture</h1></div>
  <button className="button" onClick={()=>window.print()}>Print / Save PDF</button></div>
  <div className="arch-bar" aria-label="Trace a route">{paths.map((name,i)=>
   <button key={name} aria-pressed={trace===i} onClick={()=>{setTrace(i);pick([0,1,5,8,13][i]!)}}>{name}</button>)}
   <div className="arch-zoom"><button aria-label="Zoom out" onClick={()=>scale(Math.max(.75,zoom-.25))}>−</button>
   <button onClick={()=>scale(1)}>{Math.round(zoom*100)}%</button>
   <button aria-label="Zoom in" onClick={()=>scale(Math.min(2,zoom+.25))}>+</button></div>
  </div>
  <div className="arch-info" aria-live="polite"><strong>{current[3]}</strong><span>{current[6]}</span></div>
  <div className="arch-canvas" tabIndex={0} aria-label="Scrollable diagram. Select any component for details.">
  <svg viewBox="0 0 1350 990" style={{width:zoom*100+'%',minWidth:1080*zoom}} role="group" aria-label="Vellam architecture flows">
   <defs>{['local','future','cloud'].map(k=><marker key={k} id={'arrow-'+k} className={'arch-'+k} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path fill="currentColor" d="M0 0L10 5L0 10Z"/></marker>)}</defs>
   {bands.map(([y,r,s])=><text key={y} className="arch-band" opacity={visible(r)?1:.32} x={y>=646?176:310} y={y+8}>{s}</text>)}
   {edges.map(([r,d,x,y,label,two])=>{
     const k=r==='2'?'future':r==='12'?'local':'cloud';
     const marker='url(#arrow-'+k+')';
     return <g key={d} className={'arch-'+k} opacity={visible(r)?1:.09}>
      <path d={d} stroke="currentColor" fill="none" strokeWidth="2.25" strokeLinejoin="round" strokeDasharray={r==='2'?'7 5':undefined} markerEnd={marker} markerStart={two?marker:undefined}/>
      {label&&<text x={x} y={y} className="arch-tag" textAnchor="middle" dominantBaseline="middle">{label}</text>}</g>
   })}
   {nodes.map(([x,y,Icon,title,detail,r],i)=>
    <g key={title} className={'arch-node arch-'+(r==='2'?'future':r==='12'?'local':'cloud')} transform={'translate('+x+','+y+')'}
     role="button" tabIndex={0} aria-pressed={i===selected} aria-label={title+' · '+detail}
     opacity={visible(r)?1:.32}
     onClick={()=>{if(!visible(r))setTrace(0);pick(i)}}
     onKeyDown={e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();if(!visible(r))setTrace(0);pick(i)}}}>
     <rect className="arch-box" x="-103" y="-42" width="206" height="84" rx="18"/>
     <rect x="-91" y="-19" width="38" height="38" rx="13" fill="currentColor" opacity=".11"/>
     <g transform="translate(-84,-12)"><Icon size={24}/></g>
     <text x="-43" y="-4" className="arch-title">{title}</text>
     <text x="-43" y="18" className="arch-detail">{detail}</text>
    </g>)}
  </svg></div>
  <div className="arch-key"><span className="arch-local">Local drill</span><span className="arch-cloud">Connected service</span><span className="arch-future">Proposed link</span>Double arrows carry replies. Select a component to inspect it.</div>
 </div>
}
