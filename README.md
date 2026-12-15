# HKTrav

Live bus times for Hong Kong: KMB, Long Win and Citybus. Mobile-first web app, English only.

- Buses near you, with countdowns
- Search by route number, destination or stop name
- Route pages with stops, fares, a map and walking directions
- Saved stops with live countdowns

## How it works

`client/` is a React app. `server/` is an Express API over MySQL holding routes, stops and fares,
refreshed daily from government open data. Live arrival times are fetched by the browser directly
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

## Deployment

All services have free tiers. Check their current terms when you sign up.

1. **Database:** create a TiDB Cloud Starter cluster, then run `CREATE DATABASE hktrav;` in its SQL
   editor. The connection URL is `mysql://USER:PASSWORD@HOST:4000/hktrav`.
2. **Data:** add the URL as the `DATABASE_URL` repository secret on GitHub, then run the
   "Import data" workflow once from the Actions tab.
3. **API:** in Vercel, choose Add New, then Project, and import this repository. Set the root
   directory to `server`, and add `DATABASE_URL`, `DB_SSL` (`true`) and `CORS_ORIGIN` (the site's
   address, without a trailing slash). Under Settings, then Functions, choose the Singapore region
   to sit next to the database.
4. **Site:** in Cloudflare, go to Workers & Pages, create an application from this repository,
   and set the root directory to `client`, the build command to `npm run build` and the deploy
   command to `npx wrangler deploy`. Add the variables `VITE_API_URL` (the Vercel address, without
   a trailing slash) and `NODE_VERSION=24`. Then set `CORS_ORIGIN` on Vercel to the site's address.

GitHub pauses scheduled workflows after 60 days without repository activity.

## Data sources

- [KMB and Long Win arrival data](https://data.gov.hk/en-data/dataset/hk-td-tis_21-etakmb) and
  [Citybus arrival data](https://data.gov.hk/en-data/dataset/ctb-eta-transport-realtime-eta),
  provided through DATA.GOV.HK
- [Transport Department GTFS](https://data.gov.hk/en-data/dataset/hk-td-tis_11-pt-headway-en),
  used for fares and operator labels
- Use of government data follows the
  [DATA.GOV.HK terms and conditions](https://data.gov.hk/en/terms-and-conditions)
- Map tiles and data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)

This is an independent project, not affiliated with any bus operator or the Hong Kong government.
