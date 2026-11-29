# Movie Score

Pass-and-play party game. An actor’s photos come up, everyone names one of their films, and the highest IMDb rating wins the round.

## Screenshots

Setup, a turn with the match confirmation, and the ratings reveal.

![Setup, two players ready to start](docs/screenshots/setup.png)

![Desktop turn, Louise confirming The Mummy](docs/screenshots/turn-desktop.png)

![Phone turn, Louise confirming No Country for Old Men](docs/screenshots/turn-phone.png)

![Ratings reveal, Jordan takes the round](docs/screenshots/reveal.png)

## Run

```bash
npm install
npm run dev
```

Open http://127.0.0.1:5173. Speech recognition needs a Chromium browser and microphone permission. If speech is unavailable, type the title. The matcher accepts close titles (“incepton”, “dark knight”, “dune 2024”). Each turn has one Hint: a short cue toward one of that actor’s films, not the title and not the rating. Ask again and the game tells you the hint is used.

```bash
npm test
npm run build
```

## Dataset

Movie titles and ratings come from the official [IMDb non-commercial datasets](https://developer.imdb.com/non-commercial-datasets/). `src/data/dataset.json` is generated from those dumps (`name.basics`, `title.basics`, `title.principals`, `title.ratings`) and Wikimedia Commons portraits (Wikidata P18 and depicts). No API key is used at runtime. Play only needs a network connection for those images.

The multi-gigabyte dumps are not part of this project. To rebuild:

```bash
# download the four .tsv.gz files into /tmp/imdb-data
IMDB_DIR=/tmp/imdb-data npm run build:data
```

IMDb data is for this non-commercial party game only.
