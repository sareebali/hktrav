# HKTrav

Live bus times for Hong Kong: KMB, Long Win and Citybus. Mobile-first web app in English, Traditional Chinese and Simplified Chinese.

- Buses near you by route or by stop, with countdowns and a map
- Search by route number, destination, stop name, building or landmark
- Route pages with stops, fares, timetables, a map, walking directions and sharing
- Joint routes show both operators' buses together
- Journey planner with up to one change, sorted by time, fare or stops
- Saved buses and places, kept on your device
- Traffic notices from the Transport Department
- Installable as an app, with a two-pane layout on wide screens

| Nearby | Route | Plan |
|---|---|---|
| ![Buses near you](docs/screenshots/home.png) | ![Route page](docs/screenshots/route.png) | ![Journey planner](docs/screenshots/plan.png) |

## How it works

`client/` is a React app. `server/` is an Express API over MySQL holding routes, stops and fares,
refreshed daily from government open data. The API also looks up addresses and relays traffic
notices. Live arrival times are fetched by the browser directly
from the operators' open APIs.

Fares are matched from Transport Department data to each operator stop by location. Where a route
or stop cannot be matched, no fare is shown.

## Local setup

Needs Node 24 and Docker.

```sh
docker compose up -d
cp .env.example .env
npm install
npm run import -w server   # about 10 minutes
npm run dev                # http://localhost:5173
```

`npm test` needs the MySQL container running. `npm run lint` checks style.
`npm run test:e2e -w client` drives the local app in Chrome against imported data.

Journey times from the planner are estimates from stop distances, not timetables.

## Deployment

All services have free tiers. Check their current terms when you sign up.

1. **Database:** create a TiDB Cloud Starter cluster, then run `CREATE DATABASE hktrav;` in its SQL
   editor. The connection URL is `mysql://USER:PASSWORD@HOST:4000/hktrav`.
2. **Data:** add the URL as the `DATABASE_URL` repository secret on GitHub, then run the
   "Import data" workflow once from the Actions tab.
3. **Site and API:** in Vercel, choose Add New, then Project, and import this repository. Leave
   the root directory empty, and add `DATABASE_URL` and `DB_SSL` (`true`). `vercel.json` builds the
   site, serves the API under `/api` from the same address and runs it in Singapore.

GitHub pauses scheduled workflows after 60 days without repository activity.

## Data sources

- [KMB and Long Win arrival data](https://data.gov.hk/en-data/dataset/hk-td-tis_21-etakmb) and
  [Citybus arrival data](https://data.gov.hk/en-data/dataset/ctb-eta-transport-realtime-eta),
  provided through DATA.GOV.HK
- [Transport Department GTFS](https://data.gov.hk/en-data/dataset/hk-td-tis_11-pt-headway-en),
  used for fares, timetables and operator labels
- [Special traffic news](https://data.gov.hk/en-data/dataset/hk-td-tis_19-special-traffic-news-v2),
  Transport Department
- [Address Lookup Service](https://www.als.gov.hk), used for building and landmark search
- Use of government data follows the
  [DATA.GOV.HK terms and conditions](https://data.gov.hk/en/terms-and-conditions)
- Map tiles and data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)

This is an independent project, not affiliated with any bus operator or the Hong Kong government.
