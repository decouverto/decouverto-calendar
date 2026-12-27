# decouverto-calendar
The website of Découverto calendar: events and registrations.

It needs Node.js 26 and the MongoDB server of [decouverto-website](https://github.com/decouverto/decouverto-website) (4.4 or later): the two sites share the same accounts.


**You have to add a file `email-password.json` at the root of the project with:**
```
{
    "password": "mymagicpassword"
}
```

## Installation

```
npm ci
npm run build
npm start
```

`npm run build` makes the minified scripts and stylesheets, which are not in git: run it at each update.

## Development with Docker

The calendar uses the `mongo` container of decouverto-website: start it first. With the two repositories side by side:
```
docker compose -f ../decouverto-website/docker-compose-dev.yml up -d mongo
docker compose -f docker-compose-dev.yml up -d --build
docker compose -f docker-compose-dev.yml exec calendar npm run code
```

The site is on http://localhost:3002, and reloads on each change.

- The first time, Docker Desktop for Windows asks to share this folder: `up` waits for your answer without a message. If it still hangs after that, restart Docker Desktop (`docker desktop restart`).
- With the real password in `email-password.json`, the e-mails are really sent.
- After a change of dependencies: `docker compose -f docker-compose-dev.yml up -d --build -V`
- `docker compose down` in decouverto-website loses the databases of the two sites: use `stop`.

## Databases

To dump a database:
```
mkdir -p $HOME/mongo_backups
mongodump --uri="mongodb://localhost:27017/decouverto" --archive=$HOME/mongo_backups/decouverto.gz --gzip
mongodump --uri="mongodb://localhost:27017/decouverto-calendar" --archive=$HOME/mongo_backups/decouverto-calendar.gz --gzip
```

To load `tmp/decouverto-calendar.gz` in the development database (`--drop` replaces the existing collections):
```
docker compose -f ../decouverto-website/docker-compose-dev.yml cp tmp/decouverto-calendar.gz mongo:/tmp/decouverto-calendar.gz
docker compose -f ../decouverto-website/docker-compose-dev.yml cp scripts/dev-data.js mongo:/tmp/dev-data.js
docker compose -f ../decouverto-website/docker-compose-dev.yml exec mongo mongorestore --gzip --archive=/tmp/decouverto-calendar.gz --drop
docker compose -f ../decouverto-website/docker-compose-dev.yml exec mongo mongo decouverto-calendar /tmp/dev-data.js
```

The last command replaces the names and addresses of the participants, so that no e-mail reaches them. The accounts (`decouverto`) are loaded the same way, without it.
