import { useState } from 'react';
import type { Point } from '../../../engine/src/core/types.ts';
import { CheckInForm } from '../components/CheckInForm.tsx';
import { Mascot } from '../components/Mascot.tsx';
import { locateThen } from '../components/Shell.tsx';
import { ArrowRightIcon, BellIcon, BroadcastIcon, CheckCircleIcon, HandHeartIcon, LifebuoyIcon, LocateIcon, MapTrifoldIcon, ShieldCheckIcon } from '../icons.tsx';

/**
 * The volunteer's area: watch over a vulnerable person, carry a radio for neighbours with
 * no signal, and help someone send an SOS. Kept apart from the resident's map and from the
 * responder console, so each person sees only the tasks that are theirs.
 */
export function VolunteerView() {
  const [point, setPoint] = useState<Point>();
  const [error, setError] = useState<string>();
  const [locating, setLocating] = useState(false);

  const useHere = () => {
    setLocating(true);
    setError(undefined);
    locateThen(
      (lat, lon) => {
        setPoint({ lat: Math.round(lat * 1e5) / 1e5, lon: Math.round(lon * 1e5) / 1e5 });
        setLocating(false);
      },
      (message) => {
        setError(message);
        setLocating(false);
      },
    );
  };

  return (
    <div className="stack role-page">
      <header className="role-hero role-hero-violet">
        <div>
          <span className="eyebrow">
            <HandHeartIcon weight="bold" /> Volunteer
          </span>
          <h1>Watch over someone who cannot watch the forecast</h1>
          <p>An elderly parent, a neighbour on dialysis, a family with a newborn. Vellam asks you to check on them when their street is at risk, and tells a backup if you cannot answer.</p>
        </div>
        <Mascot mood="mail" size={150} />
      </header>

      <section className="card">
        <div className="card-head">
          <h2>
            <BellIcon weight="bold" /> Set up a check-in
          </h2>
        </div>
        <ol className="steps">
          <li>
            <span className="step-badge">1</span>
            <div>
              <strong>Pick their street</strong>
              <p>Stand at their home and use your location, or open their street on the map and scroll to “Check-in”.</p>
            </div>
          </li>
          <li>
            <span className="step-badge">2</span>
            <div>
              <strong>Give your email, and a backup</strong>
              <p>Nothing about the person is stored: only the street and your contacts.</p>
            </div>
          </li>
          <li>
            <span className="step-badge">3</span>
            <div>
              <strong>Answer when asked</strong>
              <p>When the street reaches HIGH you get an email with a “safe” link. No answer in two hours, and your backup is told.</p>
            </div>
          </li>
        </ol>
        {point === undefined ? (
          <div className="button-row">
            <button type="button" className="button button-solid" onClick={useHere} disabled={locating}>
              <LocateIcon weight="bold" /> {locating ? 'Finding you…' : 'Use where I am now'}
            </button>
            <a className="button button-outline" href="#/map">
              <MapTrifoldIcon weight="bold" /> Find their street on the map
            </a>
          </div>
        ) : (
          <>
            <p className="notice">
              <CheckCircleIcon weight="bold" /> Street picked: {point.lat.toFixed(5)}, {point.lon.toFixed(5)}
            </p>
            <CheckInForm point={point} />
          </>
        )}
        {error !== undefined && <p className="notice notice-warn">{error}</p>}
      </section>

      <div className="role-grid">
        <section className="card">
          <div className="card-head">
            <h2>
              <BroadcastIcon weight="bold" /> Carry a LoRa radio
            </h2>
          </div>
          <p>When towers fail, a pocket LoRa radio (Meshtastic) still reaches a rooftop relay kilometres away. Neighbours with no signal can send an SOS through you.</p>
          <ol className="steps steps-compact">
            <li>
              <span className="step-badge">1</span>
              <p>Pair the radio with the Meshtastic app and join your ward's channel.</p>
            </li>
            <li>
              <span className="step-badge">2</span>
              <p>In Vellam's SOS screen, “Send with radio app” passes the SOS code to Meshtastic.</p>
            </li>
            <li>
              <span className="step-badge">3</span>
              <p>The gateway answers on the radio, and later with the rescue team's note.</p>
            </li>
          </ol>
        </section>

        <section className="card">
          <div className="card-head">
            <h2>
              <LifebuoyIcon weight="bold" /> Send an SOS for someone
            </h2>
          </div>
          <p>Standing with people who need rescue? Send the SOS from your phone with their numbers: who is there, how deep the water is, and who is elderly, a child or unwell.</p>
          <a className="button button-sos-soft" href="#/sos">
            Open the SOS screen <ArrowRightIcon weight="bold" />
          </a>
        </section>
      </div>

      <p className="muted role-footnote">
        <ShieldCheckIcon weight="bold" /> Ward staff and rescue teams use the <a href="#/ward">responder console</a>, which needs a ward key.
      </p>
    </div>
  );
}
