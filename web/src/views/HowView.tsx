import { ChartBarIcon, CloudRainIcon, DatabaseIcon, HandHeartIcon, MapTrifoldIcon, ScalesIcon, SealCheckIcon, UsersThreeIcon, WarningDiamondIcon } from '../icons.tsx';
import { Mascot } from '../components/Mascot.tsx';
import { useText } from '../i18n.ts';
import { LEVEL } from '../level.ts';
import type { Level } from '../../../engine/src/core/types.ts';

const FACTORS: readonly [string, string, string][] = [
  ['This street flooded in 2015', 'Chennai only. A street residents marked as flooded is within 60 m', '+2'],
  ['Streets nearby flooded in 2015', 'Chennai only. One is within 200 m', '+1'],
  ['Reservoir upstream is releasing heavily', 'Chennai only. Within 500 m of the Adyar or the Kosasthalaiyar, and the reservoir above it is releasing 3,000 cusecs or more', '+2'],
  ['Reservoir upstream is nearly full', 'Chennai only. Within 500 m of one of those rivers, and the reservoir is at least 80% full', '+1'],
  ['Close to a water body', 'A lake, marsh, river or canal within 300 m. Within 100 m counts double', '+1 or +2'],
  ['Low ground', 'Five metres above sea level or less', '+1'],
  ['Lower than its surroundings', 'At least five metres below the ground a kilometre around', '+1'],
  ['Ground already soaked', 'More than 115.6 mm of rain in the previous 72 hours', '+1'],
  ['Collects water from upstream', 'At least 1.5 km² of land within 3 km drains towards the spot, traced from ground heights', '+1'],
  ['Heavy rain at high tide', 'Low ground near the sea, in a window where heavy rain meets the top third of the forecast tide. That window only', '+1'],
  ['On raised ground', 'At least ten metres above its surroundings', '-1'],
];

const TABLE: readonly [string, Level, Level, Level][] = [
  ['Light or none, under 15.6 mm', 'LOW', 'LOW', 'LOW'],
  ['Moderate, from 15.6 mm', 'LOW', 'LOW', 'WATCH'],
  ['Heavy, from 64.5 mm', 'WATCH', 'WATCH', 'HIGH'],
  ['Very heavy, from 115.6 mm', 'WATCH', 'HIGH', 'SEVERE'],
  ['Extremely heavy, from 204.5 mm', 'HIGH', 'SEVERE', 'SEVERE'],
];

const WRONG: readonly [string, string, string][] = [
  ['Flooded street within 150 m, nearby within 400 m', '150 m reached 52% of random points in the core city and 400 m reached 79%. The factor said yes to almost everyone.', '60 m and 200 m'],
  ['Height differences of 2 m and 3 m', 'The elevation model is a 90 m grid that includes rooftops. It described Velachery as raised ground.', '5 m and 10 m'],
  ['Ground soaked after 64.5 mm in 72 hours', 'Replaying 15 October 2024, every locality counted as soaked and 47 of 65 came out high.', '115.6 mm'],
  [
    'A reservoir release counted only as a property of the place',
    'Replaying December 2015, Saidapet beside the Adyar came out as watch on the day 29,000 cusecs were released, because the rain record for that day is far too low.',
    'A heavy release sets its own floor',
  ],
  [
    'Upstream land of 2 km² or more, traced with every hollow filled',
    'Filling every hollow also filled the depressions where floods collect, and 2 km² left out Velachery, one of the most flooded parts of the city.',
    'Only hollows of 3 m or less are crossed; 1.5 km²',
  ],
  [
    'Reports searched by stepping the coordinate',
    'On the live site one report was read back as two, which let a single report reach high. Neighbouring search cells had come out identical.',
    'Cells are stepped by whole numbers',
  ],
];

/** How Vellam reaches an answer, and where that answer should not be trusted. */
export function HowView() {
  const { t, language, levelName } = useText();
  const cell = (level: Level) => (
    <td>
      <span className="pill" style={{ background: LEVEL[level].colour }}>
        {levelName(level)}
      </span>
    </td>
  );
  return (
    <div className="stack prose">
      <header className="page-head">
        <Mascot mood="happy" size={96} />
        <div>
          <h1>{t('about')}</h1>
          <p className="lead">
            Official warnings cover a whole district. Floods happen street by street. Vellam takes the rain forecast for one
            spot and asks what that much rain does to that particular piece of ground.
          </p>
          <a href="#/architecture">Explore the system architecture →</a>
          {language !== 'en' && <p className="muted">{t('howNote')}</p>}
        </div>
      </header>

      <section className="card">
        <div className="card-head">
          <h2>
            <CloudRainIcon weight="fill" aria-hidden="true" /> 1. How much rain
          </h2>
        </div>
        <p>
          The hourly forecast for the spot, summed over every 24 hours of the next two days and named with the India
          Meteorological Department's classes.
        </p>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>
            <MapTrifoldIcon weight="fill" aria-hidden="true" /> 2. What kind of place
          </h2>
        </div>
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th>Factor</th>
                <th>Counts when</th>
                <th>Weight</th>
              </tr>
            </thead>
            <tbody>
              {FACTORS.map(([factor, when, weight]) => (
                <tr key={factor}>
                  <td>
                    <strong>{factor}</strong>
                  </td>
                  <td>{when}</td>
                  <td>{weight}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted">A total of 0 or less is no exposure, 1 is some, 2 or more is high.</p>
        <p>
          <strong>Water from beyond the street.</strong> Vellam samples ground heights on a grid 6 km across, 300 m apart, and
          follows each sample downhill to find the land that drains towards the spot. Shallow hollows are crossed, since the
          height data includes rooftops; deep ones keep their water, since that is where floods collect. Near the sea, the
          forecast sea level is read too: drains and rivers empty slowly into a high tide, so heavy rain at high tide counts
          one more factor for that six hours.
        </p>
        <p>
          <strong>Two depths of answer.</strong> Chennai has every factor: its 2015 flooded streets, its water bodies and
          its reservoirs are held in Vellam. Anywhere else in India the answer uses the ones that need no local record:
          water within a kilometre, read from OpenStreetMap when the place is first asked about, the measures of ground
          height, upstream land, the tide, soaked ground and raised ground. Each answer says which it is. When the map of water does not answer
          within five seconds the answer says water was not assessed, and the next visit asks again.
        </p>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>
            <ScalesIcon weight="fill" aria-hidden="true" /> 3. The level
          </h2>
        </div>
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th>Rain in 24 hours</th>
                <th>No exposure</th>
                <th>Some</th>
                <th>High</th>
              </tr>
            </thead>
            <tbody>
              {TABLE.map(([rain, none, some, high]) => (
                <tr key={rain}>
                  <td>{rain}</td>
                  {cell(none)}
                  {cell(some)}
                  {cell(high)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Rain alone can raise the level. The place alone cannot: a low street under a dry sky is not at risk today. These
          rules set every level. The same street, forecast and reports always give the same answer.
        </p>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>
            <ChartBarIcon weight="fill" aria-hidden="true" /> How sure it is
          </h2>
        </div>
        <p>
          A forecast is one run of a weather model. The ECMWF ensemble runs the same model 51 times from slightly different
          starting weather. Vellam puts every run through the same rules and counts how many reach each level: if 20 of 51
          runs reach high, the chance of high is 39%. The level at the top of the page still comes from the main forecast;
          the chance says how sure it is. Where the runs disagree, the forecast is uncertain, and the page says so.
        </p>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>
            <UsersThreeIcon weight="fill" aria-hidden="true" /> 4. What overrules the table
          </h2>
        </div>
        <ul className="prose-list">
          <li>
            <strong>Water somebody is standing in.</strong> Reports within 300 m and six hours set a floor under the level
            whatever the forecast says. Reports are anonymous, so one alone raises the level to watch at most. Two that
            agree on knee deep or more make it high, and two of waist deep make it severe. A report of no water never
            lowers the level.
          </li>
          <li>
            <strong>A photo with a report.</strong> This is the one place a model is used. The photo goes to clef-flash, a
            decision model hosted by Cloudflare, with two questions: does this show flood water, and how deep. It answers
            with probabilities. At 80% or more, with knee deep water on a report that says the same, that one report makes
            the street high, as two reports would. At 20% or less the report is set aside. In between the photo is ignored.
            One report never makes a street severe, because a photo proves water somewhere, not that it was taken here
            today. The photo is read once and not stored.
          </li>
          <li>
            <strong>A reservoir letting go.</strong> A street within 500 m of a river taking a release of 3,000 cusecs or
            more is at least high, and at least severe from 10,000, whatever the rain at that spot. The water arrives down
            the river from rain that fell somewhere else.
          </li>
        </ul>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>
            <SealCheckIcon weight="fill" aria-hidden="true" /> 5. It checks itself
          </h2>
        </div>
        <p>
          For any spot, Vellam shows the last 30 days of day-ahead rain forecasts beside the rain that fell, and says plainly
          how many matched. The replay runs five Chennai storms through the same rules. Forty major cities and 65 Chennai
          localities are reassessed every three hours, and neighbours' reports of water stay on the map for 48 hours.
        </p>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>
            <HandHeartIcon weight="fill" aria-hidden="true" /> 6. From warning to response
          </h2>
        </div>
        <ul className="prose-list">
          <li>
            <strong>Vulnerable-person check-ins.</strong> A family member or volunteer registers the street of an elderly, sick
            or disabled person, with their email and a backup contact's. No name is asked for. When the street reaches high,
            the volunteer is emailed to confirm the person is safe; if nobody confirms by the next run, the backup is told.
          </li>
          <li>
            <strong>Flood memory.</strong> Every report of water is added to its street's lasting record after the report
            itself leaves the map, so streets that flood storm after storm stand out, in any city.
          </li>
          <li>
            <strong>Ward officer console.</strong> Ward staff, with an access key, see water reported now grouped by street,
            the places most likely to reach high in the next 12 hours, check-ins waiting on someone, and a desilting list
            ranked by repeat flooding and the lasting features of each place.
          </li>
          <li>
            <strong>Offline.</strong> Vellam can be installed on a phone. The last answers, the helplines and the higher ground
            nearby stay on it, so they still open when the network fails.
          </li>
        </ul>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>
            <WarningDiamondIcon weight="fill" aria-hidden="true" /> What we got wrong first
          </h2>
        </div>
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th>First value</th>
                <th>What the data showed</th>
                <th>Now</th>
              </tr>
            </thead>
            <tbody>
              {WRONG.map(([first, showed, now]) => (
                <tr key={first}>
                  <td>{first}</td>
                  <td>{showed}</td>
                  <td>
                    <strong>{now}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Where not to trust it</h2>
        </div>
        <ul className="prose-list">
          <li>
            The level is a rule of thumb. Vellam traces which land drains towards a street, but does not model how water moves
            through drains and streets, or how fast.
          </li>
          <li>
            The chance of each level comes from one ensemble and has not yet been checked against floods, so a 40% is the
            share of forecast runs, not a measured frequency.
          </li>
          <li>
            The 2015 map was drawn by volunteers during the flood. A street missing from it may still have flooded, and
            nothing since 2015, including new storm drains, is reflected in it.
          </li>
          <li>
            A forecast can be wrong, and cloudbursts are not predicted here. A reservoir release is read from yesterday's
            bulletin, so one that starts today is not seen until tomorrow's.
          </li>
          <li>
            The rain record used for replays is a weather model's reconstruction. For 1 December 2015 it shows 49 mm where
            the reservoir's own gauge measured 475 mm, so that replay is nearly dry.
          </li>
          <li>
            Outside Chennai there is no flood history and no reservoir data, so the answer rests on rain, ground height and
            nearby water alone.
          </li>
          <li>
            The photo check has not been measured against labelled flood photos. Its thresholds are our judgement, and an
            old photo of a real flood would pass it. That is why a photo is worth one extra report and no more.
          </li>
          <li>
            The interface is translated into twelve Indian languages by machine. No native speaker has reviewed them.
          </li>
          <li>
            The 3D view floods everything below one height, like a bathtub. It shows the shape of the ground and makes no
            claim about how deep water will get.
          </li>
          <li>Vellam is not an official warning. Follow the India Meteorological Department and your local authority.</li>
        </ul>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>
            <DatabaseIcon weight="fill" aria-hidden="true" /> Data
          </h2>
        </div>
        <ul className="prose-list">
          <li>
            Rain forecast, ECMWF ensemble, earlier forecasts, rain record, sea level and elevation:{' '}
            <a href="https://open-meteo.com">Open-Meteo</a>.
          </li>
          <li>
            Streets flooded in December 2015: <a href="https://github.com/osm-in/flood-map">osm-in/flood-map</a>, MIT licence.
          </li>
          <li>
            Water bodies and locality names: <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors.
            Outside Chennai, water is read from the same map through the Overpass API.
          </li>
          <li>
            Place search: <a href="https://open-meteo.com/en/docs/geocoding-api">Open-Meteo geocoding</a>, from GeoNames.
          </li>
          <li>
            Photo check: <a href="https://developers.cloudflare.com/workers-ai/models/clef-flash/">clef-flash</a> on Cloudflare
            Workers AI.
          </li>
          <li>
            Reservoir levels: <a href="https://cmwssb.tn.gov.in/lake-level">Chennai Metro Water</a>, daily bulletin.
          </li>
          <li>
            Ground heights in the 3D view and for upstream land: Terrain Tiles on the <a href="https://registry.opendata.aws/terrain-tiles/">Registry of Open Data on AWS</a>. Buildings:{' '}
            <a href="https://openfreemap.org">OpenFreeMap</a>.
          </li>
          <li>
            Rain classes:{' '}
            <a href="https://rsmcnewdelhi.imd.gov.in/uploads/archive/8/8_f9822f_heavy%20rainfall%201506.pdf">
              India Meteorological Department
            </a>
            .
          </li>
        </ul>
      </section>
    </div>
  );
}
