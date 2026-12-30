import * as I from '../icons.tsx';

export const components = {
  resident: [I.ResidentIcon, 'Resident', 'Choose a route', 'Today the resident uses a phone. The earlier radio experiment used a separate SOS button. These paths start with the same person.'],
  phone: [I.DeviceMobileIcon, 'Resident phone', 'Regional language', 'The resident opens a local page in a regional language. A private ticket lets them send an SOS or check the reply.'],
  wifi: [I.WifiHighIcon, 'Wi-Fi', 'Current route', 'Join the nearby Wi-Fi by QR code or manually. The browser opens the local SOS page even when the internet is down. The router and desk need backup power.'],
  service: [I.PhoneSyncIcon, 'Phone service', 'HTTP · LAN 8792', 'A private ticket identifies one fictional home. The service accepts a send or status check. This HTTP exercise is for test data only.'],
  desk: [I.DatabaseIcon, 'Local desk', 'Node.js + SQLite', 'The desk saves one case per ticket before replying. The phone checks for updates. A local receipt confirms storage here. The ward must confirm separately.'],
  operator: [I.OperatorIcon, 'Local operator', 'Loopback · 8790', 'The operator reviews cases on the local computer. When they update a case, the resident can retrieve the new status with the same ticket.'],
  ble: [I.BluetoothIcon, 'BLE fallback', 'New · proposed', 'If Wi-Fi is out of reach, a compatible app could use Bluetooth Low Energy (BLE) to hand the SOS to a nearby volunteer. This route is proposed.'],
  collector: [I.DeviceMobileIcon, 'Nearby phone', 'Volunteer relay', 'The proposed relay would hold the request until it can reach the desk. The resident needs a return contact to get the reply. A handoff alone cannot confirm delivery.'],
  button: [I.TapIcon, 'SOS button', 'Hold for 3 seconds', 'In the earlier prototype a dedicated button identifies the registered home. Indicator lights show returned status. This experiment uses separate radio hardware.'],
  lora: [I.RadioTowerIcon, 'LoRa', 'Earlier prototype', 'A button and ESP32 send a short SOS through a LoRa transceiver. A matching radio receives the reply. The resident phone cannot transmit this signal by itself.'],
  receiver: [I.RadioReceiverIcon, 'Ward radio', 'LoRa ↔ USB', 'The receiving radio passes the request to the ward computer over USB. It sends the matching status back to the home radio. Physical range remains unverified.'],
  radioDesk: [I.ComputerUserIcon, 'Radio desk', 'Operator · SQLite', 'The earlier ward desk checks the device and incident number, saves one record and returns the operator’s update through the radio. The phone-to-ward bridge is separate.'],
  radioOperator: [I.OperatorIcon, 'Ward operator', 'Review + reply', 'A drill operator records the case status. The return radio packet updates the lamps on the matching household unit. This is an earlier experiment.'],
  queue: [I.QueueIcon, 'Outbound queue', 'Store and retry', 'Keep each case until the ward confirms it. Retry fairly and cache replies locally so a browser refresh does not trigger another radio transmission.'],
  bridge: [I.RadioTowerIcon, 'Shared bridge', 'LAN or LoRa', 'The proposed link uses a powered private network or shared LoRa radios between desks. This is separate from the earlier household button experiment.'],
  ward: [I.WardIcon, 'Remote ward', 'Verify + commit', 'The ward would verify the origin, incident and revision before storing the case and returning a ward receipt. Team acceptance is a separate step.'],
  sync: [I.CloudServerIcon, 'Ward sync', 'After recovery', 'Once connectivity returns, reconcile local cases with the ward console. The team still needs rules to resolve conflicting updates and dispatch ownership.'],
  client: [I.MapTrifoldIcon, 'Web + Android', 'PWA / native app', 'The connected apps request assessments, submit reports and send SOS messages. They use cloud incident IDs separate from the local exercise.'],
  api: [I.ApiGatewayIcon, 'HTTP API', 'Gateway + Lambda', 'The API validates requests and routes them to the forecast, reporting, welfare, ward and SOS services.'],
  triage: [I.LifebuoyIcon, 'SOS triage', 'Priority P1–P4', 'Deduplicate incident IDs and calculate rescue priority from depth, mobility, urgent needs and people at risk. Street forecasts have a separate risk level.'],
  console: [I.ComputerUserIcon, 'Ward console', 'Dispatch + notes', 'The cloud queue tracks acknowledgement, team departure, rescue or closure. An operator can send a note back to the resident.'],
  fallback: [I.ChatTextIcon, 'Fallback routes', 'SMS · BLE · radio', 'SMS needs a carrier. A paired radio can use a mesh gateway. BLE is a proposed nearby handoff, shown under Offline SOS. It requires a compatible relay app.'],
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
  summary: 'Follow the arrows from the resident. Two-way links carry replies. Select a component for details.',
  points: {
    resident: [0, 0, 'local'], button: [1, 0, 'earlier'], lora: [2, 0, 'earlier'],
    receiver: [3, 0, 'earlier'], radioDesk: [4, 0, 'earlier'],
    phone: [0, 1.5, 'local'], wifi: [1, 1, 'local'], service: [2, 1, 'local'],
    desk: [3, 1.5, 'local'], operator: [4, 1.5, 'local'],
    ble: [1, 2, 'proposed'], collector: [2, 2, 'proposed'],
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
    { parts: ['phone', 'ble', 'collector', 'desk'], tone: 'proposed', reply: true },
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
    summary: 'Wi-Fi is the current phone route. BLE is a proposed fallback. The earlier LoRa prototype used a physical button.',
    points: {
      phone: [0, .5, 'local'], wifi: [1, 0, 'local'], service: [2, 0, 'local'],
      desk: [3, .5, 'local'], operator: [4, .5, 'local'],
      ble: [1, 1, 'proposed'], collector: [2, 1, 'proposed'],
      button: [0, 2, 'earlier'], lora: [1, 2, 'earlier'], receiver: [2, 2, 'earlier'],
      radioDesk: [3, 2, 'earlier'], radioOperator: [4, 2, 'earlier'],
    },
    lanes: [
      { parts: ['phone', 'wifi', 'service', 'desk', 'operator'], tone: 'local', reply: true },
      { parts: ['phone', 'ble', 'collector', 'desk'], tone: 'proposed', reply: true },
      { parts: ['button', 'lora', 'receiver', 'radioDesk', 'radioOperator'], tone: 'earlier', reply: true },
    ],
  },
  {
    name: 'Ward relay', icon: I.RadioTowerIcon, rows: 1,
    summary: 'The proposed bridge would return a ward receipt to the local desk. Cloud records would sync after connectivity returns.',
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
