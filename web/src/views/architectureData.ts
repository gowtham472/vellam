import * as I from '../icons.tsx';

export const components = {
  resident: [I.ResidentIcon, 'Resident', 'Use a phone', 'The first design used a LoRa button per home. BLE and then Wi-Fi moved the radio to a shared relay. The button row shows the earlier design only.'],
  phone: [I.DeviceMobileIcon, 'Resident phone', 'Regional language', 'Use a local Wi-Fi page first, or a compatible BLE app nearby. Keep the same incident ID and private receipt ticket when changing connection. The phone needs no LoRa radio.'],
  wifi: [I.WifiHighIcon, 'Wi-Fi primary', 'Local page', 'Join the relay hotspot or an access point connected to the relay. Open its local page to send or check an SOS without internet. An isolated home router cannot reach the relay.'],
  service: [I.PhoneSyncIcon, 'Wi-Fi intake', 'Browser · HTTP', 'The local drill accepts test tickets and status checks on port 8792. Use fictional data only. Real deployments need protected access.'],
  desk: [I.DatabaseIcon, 'Relay storage', 'Local SQLite', 'Both inputs must reach one persistent case store at the relay. The Wi-Fi drill saves locally. The BLE adapter and radio integration are proposed. A local save only confirms receipt here.'],
  operator: [I.OperatorIcon, 'Local operator', 'Drill only', 'The operator reviews cases on the local computer. When they update a case, the resident can retrieve the new status with the same ticket.'],
  ble: [I.BluetoothIcon, 'BLE fallback', 'Nearby app', 'A compatible phone app connects directly to the same relay over Bluetooth Low Energy. It requires range, permissions and a working relay. No volunteer phone or Wi-Fi connection is required.'],
  bleIntake: [I.BluetoothIcon, 'BLE intake', 'On the relay', 'Proposed BLE service on the relay. Accept a ticket and incident ID, store the request once and return its last verified status on reconnection. Test both Android and iOS.'],
  button: [I.TapIcon, 'SOS button', 'Hold for 3 seconds', 'In the earlier prototype a dedicated button identifies the registered home. Indicator lights show returned status. This experiment uses separate radio hardware.'],
  lora: [I.RadioTowerIcon, 'Home LoRa radio', 'Earlier design', 'The original SOS button used a dedicated radio in each home. The current design shares one LoRa radio among phones within reach of a relay.'],
  receiver: [I.RadioReceiverIcon, 'Ward radio', 'LoRa ↔ USB', 'The receiving radio passes the request to the ward computer over USB. It sends the matching status back to the home radio. Physical range remains unverified.'],
  radioDesk: [I.ComputerUserIcon, 'Radio desk', 'Operator · SQLite', 'The earlier ward desk checks the device and incident number, saves one record and returns the operator’s update through the radio. The phone-to-ward bridge is separate.'],
  radioOperator: [I.OperatorIcon, 'Ward operator', 'Review + reply', 'A drill operator records the case status. The return radio packet updates the lamps on the matching household unit. This is an earlier experiment.'],
  queue: [I.RadioReceiverIcon, 'LoRa relay', 'Queue + radio', 'The battery-backed relay would deduplicate by incident ID and queue authenticated radio packets by priority. Retry with random delays and airtime limits. If the radio fails, show pending ward receipt.'],
  bridge: [I.RadioTowerIcon, 'LoRa network', 'SOS ↔ receipt', 'Only LoRa carries offline messages between the local relay and ward radio. Start with a direct link. Add powered LoRa repeaters with duplicate suppression and hop limits only where field tests require them.'],
  ward: [I.WardIcon, 'Ward radio', 'Offline dashboard', 'The ward radio feeds the offline dashboard. After storage, return a verified receipt over LoRa to the originating relay. Operator acknowledgement and team assignment are later updates. Cache each revision for the phone.'],
  sync: [I.CloudServerIcon, 'Cloud sync', 'After recovery', 'Once connectivity returns, reconcile local cases with the ward console. The team still needs rules to resolve conflicting updates and dispatch ownership.'],
  client: [I.MapTrifoldIcon, 'Web + Android', 'PWA / native app', 'The connected apps request assessments, submit reports and send SOS messages. They use cloud incident IDs separate from the local exercise.'],
  api: [I.ApiGatewayIcon, 'HTTP API', 'Gateway + Lambda', 'The API validates requests and routes them to the forecast, reporting, welfare, ward and SOS services.'],
  triage: [I.LifebuoyIcon, 'SOS triage', 'Priority P1–P4', 'Deduplicate incident IDs and calculate rescue priority from depth, mobility, urgent needs and people at risk. Street forecasts have a separate risk level.'],
  console: [I.ComputerUserIcon, 'Ward console', 'Dispatch + notes', 'The cloud queue tracks acknowledgement, team departure, rescue or closure. An operator can send a note back to the resident.'],
  fallback: [I.ChatTextIcon, 'Legacy routes', 'SMS or radio', 'SMS requires carrier service. The separate paired-radio experiment uses an API gateway. The offline phone design uses Wi-Fi or BLE to a shared LoRa relay.'],
  gateway: [I.RadioReceiverIcon, 'Relay gateway', 'SMS / radio only', 'An SMS provider would use a webhook. The earlier mesh gateway queues requests locally and forwards them to the API once it has an uplink. BLE follows the separate offline path.'],
  db: [I.DatabaseIcon, 'DynamoDB', 'Cloud records', 'The cloud repository stores requests, reports and assessments. The local desk keeps its own SQLite file during outages.'],
  welfare: [I.HandHeartIcon, 'Welfare checks', 'Volunteers + ward', 'Review unanswered prompts with volunteers. A missed reply could be a network failure. The proposed Silence Map still needs validation.'],
  maps: [I.MapPinAreaIcon, 'Maps + alerts', 'Street outlook', 'Residents can inspect local forecasts, evidence and reports. Cached information may be stale. Follow official warnings.'],
  cdn: [I.CloudServerIcon, 'CloudFront', 'Shared read path', 'Cache shared grid, snapshot and place responses for the web client. Live requests use the API.'],
  risk: [I.ChartBarIcon, 'Risk engine', 'Rules + evidence', 'Combine rainfall, elevation, history, water bodies, tide and reports. Explain the risk rating and show gaps in the evidence.'],
  jobs: [I.ClockIcon, 'Scheduled jobs', '1 h grid · 3 h city', 'Scheduled jobs run the assessment pipeline for the hourly grid, three-hour city snapshot and check-ins.'],
  sources: [I.CloudRainIcon, 'Source adapters', 'Weather + terrain', 'Collect forecasts, elevation, water features and reservoir bulletins. Adapters retry temporary failures and isolate unavailable sources.'],
  evidence: [I.CameraIcon, 'Local evidence', 'Reports + history', 'Historical floods and time-stamped reports inform the assessment. A failed photo check does not discard the report.'],
} as const satisfies Record<string, [I.Icon, string, string, string]>;

export type Part = keyof typeof components;
export type Tone = 'local' | 'proposed' | 'earlier' | 'cloud';
export type Point = [column: number, row: number, tone: Tone];
type Lane = { parts: Part[]; tone: Tone; reply?: boolean };
export interface Diagram {
  name: string;
  icon: I.Icon;
  summary: string;
  rows: number;
  points: Partial<Record<Part, Point>>;
  lanes: Lane[];
}

// The full graph shares junctions across routes. Every line represents an actual
// relationship (including the proposed connections), never an ordering of panels.
export const system: Diagram = {
  name: 'Full system', icon: I.FlowIcon, rows: 8,
  summary: 'Phones reach a shared relay over Wi-Fi or BLE. Only LoRa carries offline SOS messages and replies between the relay and ward. The button row shows the earlier design.',
  points: {
    resident: [0, 0, 'local'], button: [1, 0, 'earlier'], lora: [2, 0, 'earlier'],
    receiver: [3, 0, 'earlier'], radioDesk: [4, 0, 'earlier'],
    phone: [0, 1.5, 'local'], wifi: [1, 1, 'local'], service: [2, 1, 'local'],
    desk: [3, 1.5, 'local'], operator: [4, 1.5, 'local'],
    ble: [1, 2, 'proposed'], bleIntake: [2, 2, 'proposed'],
    queue: [1, 3, 'proposed'], bridge: [2, 3, 'proposed'],
    ward: [3, 3, 'proposed'], sync: [4, 3, 'proposed'],
    client: [1, 4, 'cloud'], api: [2, 4, 'cloud'], triage: [3, 4, 'cloud'], console: [4, 4, 'cloud'],
    fallback: [0, 5, 'cloud'], gateway: [1, 5, 'cloud'], db: [3, 5, 'cloud'], welfare: [4, 5, 'cloud'],
    maps: [0, 6, 'cloud'], cdn: [1, 6, 'cloud'], risk: [2, 6, 'cloud'],
    jobs: [1, 7, 'cloud'], sources: [2, 7, 'cloud'], evidence: [3, 7, 'cloud'],
  },
  lanes: [
    { parts: ['resident', 'button', 'lora', 'receiver', 'radioDesk'], tone: 'earlier', reply: true },
    { parts: ['resident', 'phone', 'wifi', 'service', 'desk', 'operator'], tone: 'local', reply: true },
    { parts: ['phone', 'ble', 'bleIntake', 'desk'], tone: 'proposed', reply: true },
    { parts: ['desk', 'queue', 'bridge', 'ward', 'sync', 'console'], tone: 'proposed', reply: true },
    { parts: ['phone', 'client', 'api', 'triage', 'console'], tone: 'cloud', reply: true },
    { parts: ['phone', 'fallback', 'gateway', 'api'], tone: 'cloud' },
    { parts: ['triage', 'db'], tone: 'cloud', reply: true },
    { parts: ['db', 'welfare', 'console'], tone: 'cloud' },
    { parts: ['api', 'risk', 'db'], tone: 'cloud', reply: true },
    { parts: ['risk', 'cdn', 'maps', 'phone'], tone: 'cloud' },
    { parts: ['jobs', 'risk'], tone: 'cloud' },
    { parts: ['sources', 'risk'], tone: 'cloud' },
    { parts: ['evidence', 'risk'], tone: 'cloud' },
  ],
};

// Focused views keep only the part of the network needed for one task.
export const diagrams: Diagram[] = [
  {
    name: 'Offline SOS', icon: I.WifiSlashIcon, rows: 3,
    summary: 'Wi-Fi is the first choice. BLE connects directly to the same relay as a fallback. The proposed LoRa link carries the SOS to the ward and the receipt back.',
    points: {
      phone: [0, .5, 'local'], wifi: [1, 0, 'local'], service: [2, 0, 'local'],
      desk: [3, .5, 'local'], operator: [4, .5, 'local'],
      ble: [1, 1, 'proposed'], bleIntake: [2, 1, 'proposed'],
      sync: [0, 2, 'proposed'], ward: [1, 2, 'proposed'], bridge: [2, 2, 'proposed'],
      queue: [3, 2, 'proposed'],
    },
    lanes: [
      { parts: ['phone', 'wifi', 'service', 'desk', 'operator'], tone: 'local', reply: true },
      { parts: ['phone', 'ble', 'bleIntake', 'desk'], tone: 'proposed', reply: true },
      { parts: ['desk', 'queue', 'bridge', 'ward', 'sync'], tone: 'proposed', reply: true },
    ],
  },
  {
    name: 'Ward relay', icon: I.RadioTowerIcon, rows: 1,
    summary: 'The relay sends each SOS over LoRa. The ward returns a receipt over LoRa with the incident ID. The phone can retrieve it locally over either access method. Cloud sync waits for recovery.',
    points: {
      desk: [0, 0, 'local'], queue: [1, 0, 'proposed'], bridge: [2, 0, 'proposed'],
      ward: [3, 0, 'proposed'], sync: [4, 0, 'proposed'],
    },
    lanes: [{ parts: ['desk', 'queue', 'bridge', 'ward', 'sync'], tone: 'proposed', reply: true }],
  },
  {
    name: 'Online SOS', icon: I.LifebuoyIcon, rows: 2,
    summary: 'A connected phone sends a request to the API. The ward sees its priority and can reply with a dispatch update.',
    points: {
      phone: [0, .5, 'cloud'], client: [1, 0, 'cloud'], api: [2, 0, 'cloud'],
      triage: [3, 0, 'cloud'], console: [4, 0, 'cloud'], fallback: [1, 1, 'cloud'],
      gateway: [2, 1, 'cloud'], db: [3, 1, 'cloud'], welfare: [4, 1, 'cloud'],
    },
    lanes: [
      { parts: ['phone', 'client', 'api', 'triage', 'console'], tone: 'cloud', reply: true },
      { parts: ['phone', 'fallback', 'gateway', 'api'], tone: 'cloud' },
      { parts: ['triage', 'db'], tone: 'cloud', reply: true },
      { parts: ['db', 'welfare', 'console'], tone: 'cloud' },
    ],
  },
  {
    name: 'Flood forecast', icon: I.CloudRainIcon, rows: 2,
    summary: 'Reports, weather and scheduled jobs feed the risk engine. Residents can inspect the resulting street outlook and alerts.',
    points: {
      maps: [0, 0, 'cloud'], cdn: [1, 0, 'cloud'], api: [2, 0, 'cloud'],
      risk: [3, 0, 'cloud'], db: [4, 0, 'cloud'],
      jobs: [2, 1, 'cloud'], sources: [3, 1, 'cloud'], evidence: [4, 1, 'cloud'],
    },
    lanes: [
      { parts: ['maps', 'cdn', 'api', 'risk', 'db'], tone: 'cloud', reply: true },
      { parts: ['jobs', 'risk'], tone: 'cloud' },
      { parts: ['sources', 'risk'], tone: 'cloud' },
      { parts: ['evidence', 'risk'], tone: 'cloud' },
    ],
  },
];
