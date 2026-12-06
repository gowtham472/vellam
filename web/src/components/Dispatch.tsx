import { useCallback, useEffect, useState } from 'react';
import type { DispatchGroup } from '../../../engine/src/core/dispatch.ts';
import type { SosForRescuer } from '../../../engine/src/core/triage.ts';
import { api, BASE } from '../api.ts';
import { ChatTextIcon, CheckIcon, PaperPlaneTiltIcon, WhatsappLogoIcon } from '../icons.tsx';
import { jobLink, jobMessage, stopsFrom, stopSummary, type TeamJob } from '../team-link.ts';

const REFRESH_MS = 15_000;

function minutes(value: number): string {
  return value < 60 ? `${String(value)} min` : `${String(Math.floor(value / 60))} h ${String(value % 60)} min`;
}

/** The share panel for a job just assigned: the plain-text message and the ways to send it. */
function SharePanel({ job, onClose }: { job: TeamJob; onClose: () => void }) {
  const message = jobMessage(job);
  const [copied, setCopied] = useState<string>();
  const copy = (what: string, text: string) => {
    void navigator.clipboard.writeText(text).then(
      () => setCopied(what),
      () => undefined,
    );
  };
  return (
    <section className="rs-share" aria-label={`Share the job with ${job.team}`}>
      <div className="rs-share-head">
        <strong>Sent to {job.team}: share this with the team</strong>
        <button type="button" className="rs-button" onClick={onClose}>
          Done
        </button>
      </div>
      <pre className="rs-message">{message}</pre>
      <div className="rs-share-actions">
        <a className="rs-button rs-button-solid" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
          <WhatsappLogoIcon weight="bold" /> WhatsApp
        </a>
        <a className="rs-button" href={`sms:?body=${encodeURIComponent(message)}`}>
          <ChatTextIcon weight="bold" /> SMS
        </a>
        <button type="button" className="rs-button" onClick={() => copy('message', message)}>
          {copied === 'message' ? <CheckIcon weight="bold" /> : null} Copy message
        </button>
        <button type="button" className="rs-button" onClick={() => copy('link', jobLink(job))}>
          {copied === 'link' ? <CheckIcon weight="bold" /> : null} Copy link
        </button>
        <a className="rs-button" href={jobLink(job)} target="_blank" rel="noreferrer">
          Preview team view
        </a>
      </div>
      <p className="rs-note">
        The link carries every location and the team's token. A team phone that has opened Vellam once can follow it with no network; the text above is readable in any SMS app.
      </p>
    </section>
  );
}

/**
 * Dispatch: open requests grouped into one job per team, most urgent first. The officer
 * names a team and assigns a group; the senders hear the team is coming and the team gets a
 * link with the whole job.
 */
export function Dispatch({ wardKey }: { wardKey: string }) {
  const [groups, setGroups] = useState<DispatchGroup[]>();
  const [requests, setRequests] = useState<Map<string, SosForRescuer>>(new Map());
  const [radius, setRadius] = useState(600);
  const [capacity, setCapacity] = useState(12);
  const [teams, setTeams] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [shared, setShared] = useState<TeamJob>();

  const load = useCallback(() => {
    api.sosGroups(wardKey, radius, capacity).then(
      (result) => {
        setGroups(result.groups);
        setRequests(new Map(result.requests.map((request) => [request.id, request])));
        setError(undefined);
      },
      (reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)),
    );
  }, [wardKey, radius, capacity]);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const assign = (group: DispatchGroup) => {
    const team = (teams[group.id] ?? '').trim();
    if (team === '') {
      setError('Name the team first, such as "NDRF boat 2".');
      return;
    }
    setBusy(group.id);
    api
      .assignTeam(group.requestIds, team, wardKey)
      .then(
        (result) => {
          setShared({ team: result.team.name, token: result.team.token, assignedAt: result.team.assignedAt, api: BASE, stops: stopsFrom(result.requests) });
          load();
        },
        (reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)),
      )
      .finally(() => setBusy(undefined));
  };

  return (
    <section className="rs-panel" data-panel="dispatch">
      <div className="rs-panel-head">
        <div>
          <h2>Dispatch</h2>
          <p>Open requests grouped into one job per team. Groups start from the most urgent request and take in requests nearby while the people fit one trip.</p>
        </div>
        <div className="rs-inline">
          <label>
            Within
            <select value={radius} onChange={(event) => setRadius(Number(event.target.value))}>
              {[300, 600, 1000, 2000].map((value) => (
                <option key={value} value={value}>
                  {value} m
                </option>
              ))}
            </select>
          </label>
          <label>
            Trip
            <select value={capacity} onChange={(event) => setCapacity(Number(event.target.value))}>
              {[6, 12, 20, 40].map((value) => (
                <option key={value} value={value}>
                  {value} people
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {shared !== undefined && <SharePanel job={shared} onClose={() => setShared(undefined)} />}
      {error !== undefined && <p className="rs-error">{error}</p>}
      {groups !== undefined && groups.length === 0 && <p className="rs-empty">No open request is waiting for a team.</p>}

      <ol className="rs-groups">
        {groups?.map((group) => (
          <li key={group.id} className={`rs-group rs-${group.priority.toLowerCase()}`}>
            <div className="rs-group-head">
              <span className="rs-priority">{group.priority}</span>
              <div className="rs-figures">
                <span>
                  <b>{group.requestIds.length}</b> request{group.requestIds.length === 1 ? '' : 's'}
                </span>
                <span>
                  <b>{group.people}</b> people
                </span>
                <span>
                  <b>{group.vulnerable}</b> vulnerable
                </span>
                <span>
                  <b>{group.spreadMetres}</b> m apart
                </span>
                <span>
                  waiting <b>{minutes(group.oldestMinutes)}</b>
                </span>
              </div>
            </div>
            <ul className="rs-members">
              {group.requestIds.map((id, index) => {
                const request = requests.get(id);
                if (request === undefined) return null;
                const [stop] = stopsFrom([request]);
                return (
                  <li key={id}>
                    <span className="rs-index">{index + 1}</span>
                    <span>{stop === undefined ? '' : stopSummary(stop)}</span>
                    <code>
                      {request.point.lat.toFixed(4)}, {request.point.lon.toFixed(4)}
                    </code>
                    <span className="rs-channel">{request.channel}</span>
                  </li>
                );
              })}
            </ul>
            <div className="rs-assign">
              <input
                placeholder="Team name, such as NDRF boat 2"
                aria-label="Team name"
                value={teams[group.id] ?? ''}
                maxLength={60}
                onChange={(event) => setTeams((current) => ({ ...current, [group.id]: event.target.value }))}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') assign(group);
                }}
              />
              <button type="button" className="rs-button rs-button-solid" disabled={busy === group.id} onClick={() => assign(group)}>
                <PaperPlaneTiltIcon weight="bold" /> {busy === group.id ? 'Assigning…' : 'Assign and share'}
              </button>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Teams in the field, from the requests that carry an assignment: what each still has to do. */
export function Teams({ wardKey }: { wardKey: string }) {
  const [requests, setRequests] = useState<SosForRescuer[]>();
  const [shared, setShared] = useState<TeamJob>();

  useEffect(() => {
    const load = () =>
      api.sosQueue({ lat: 13.0, lon: 80.2 }, 50_000, wardKey).then(
        (queue) => setRequests([...queue.requests]),
        () => undefined,
      );
    load();
    const timer = window.setInterval(load, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [wardKey]);

  const byTeam = new Map<string, SosForRescuer[]>();
  for (const request of requests ?? []) {
    if (request.team === undefined) continue;
    byTeam.set(request.team.token, [...(byTeam.get(request.team.token) ?? []), request]);
  }

  return (
    <section className="rs-panel" data-panel="teams">
      <div className="rs-panel-head">
        <div>
          <h2>Teams in the field</h2>
          <p>Every team sent, with the requests it still has open. Requests it marks rescued leave the queue.</p>
        </div>
      </div>
      {shared !== undefined && <SharePanel job={shared} onClose={() => setShared(undefined)} />}
      {byTeam.size === 0 && <p className="rs-empty">No team has been sent yet.</p>}
      <table className="rs-table">
        <thead>
          <tr>
            <th>Team</th>
            <th>Assigned</th>
            <th>Open requests</th>
            <th>People</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {[...byTeam.values()].map((list) => {
            const team = list[0]?.team;
            if (team === undefined) return null;
            return (
              <tr key={team.token}>
                <td>
                  <strong>{team.name}</strong>
                </td>
                <td>{new Date(team.assignedAt).toLocaleTimeString()}</td>
                <td>
                  {list.length} · {list.filter((request) => request.status === 'EN_ROUTE').length} on the way
                </td>
                <td>{list.reduce((sum, request) => sum + request.facts.people, 0)}</td>
                <td>
                  <button
                    type="button"
                    className="rs-button"
                    onClick={() => setShared({ team: team.name, token: team.token, assignedAt: team.assignedAt, api: BASE, stops: stopsFrom(list) })}
                  >
                    Share again
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
