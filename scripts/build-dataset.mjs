#!/usr/bin/env node
/**
 * Build the static Movie Score dataset from the official IMDb non-commercial dumps
 * plus Wikidata / Wikimedia Commons portraits.
 *
 * Download (no API key):
 *   https://datasets.imdbws.com/name.basics.tsv.gz
 *   https://datasets.imdbws.com/title.basics.tsv.gz
 *   https://datasets.imdbws.com/title.principals.tsv.gz
 *   https://datasets.imdbws.com/title.ratings.tsv.gz
 *
 * Point IMDB_DIR at that folder (default /tmp/imdb-data). Dumps stay out of the app.
 * Non-commercial use only: https://developer.imdb.com/non-commercial-datasets/
 *
 * Flags: --rebuild-pool  --rebuild-people  --rebuild-images
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import zlib from 'node:zlib';
import { once } from 'node:events';

const IMDB_DIR = process.env.IMDB_DIR || '/tmp/imdb-data';
const WORK = path.join(IMDB_DIR, 'work');
const OUT = path.resolve('src/data/dataset.json');
const DUMP_DATE = '2026-11-29';

const MIN_VOTES = 1000;
const RECENT_YEAR = 1996;
const MODERN_YEAR = 2012;
const RECENT_VOTES = 20000;
const MAX_MOVIES = 100;
const TARGET = 240;
const IMAGE_CACHE_VERSION = 1;
const UA = 'MovieScoreDataset/1.0 (non-commercial party game; local dataset build)';

const TIERS = [
  {
    name: 'strict',
    minRecent: 4,
    minModern: 1,
    minLead: 2,
    minLeadVotes: 100000,
    minFilms: 8,
    birthMin: 1935,
    birthMax: 2005,
    deceasedMin: 2018,
  },
  {
    name: 'standard',
    minRecent: 3,
    minModern: 1,
    minLead: 2,
    minLeadVotes: 80000,
    minFilms: 8,
    birthMin: 1930,
    birthMax: 2006,
    deceasedMin: 2016,
  },
  {
    name: 'relaxed',
    minRecent: 3,
    minModern: 1,
    minLead: 1,
    minLeadVotes: 40000,
    minFilms: 6,
    birthMin: 1928,
    birthMax: 2008,
    deceasedMin: 2012,
  },
];

const EXCLUDE_IDS = new Set([]);

const args = new Set(process.argv.slice(2));
const started = Date.now();

function log(...parts) {
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`[${seconds}s]`, ...parts);
}

function gzipReader(filePath) {
  const raw = fs.createReadStream(filePath, { highWaterMark: 1024 * 1024 });
  const gunzip = zlib.createGunzip();
  raw.pipe(gunzip);
  gunzip.on('error', (error) => {
    raw.destroy(error);
  });
  return gunzip;
}

async function writeStreamChunk(stream, text) {
  if (!stream.write(text)) await once(stream, 'drain');
}

async function ensurePool() {
  const moviesPath = path.join(WORK, 'movies.json');
  const creditsPath = path.join(WORK, 'credits.tsv');
  if (
    !args.has('--rebuild-pool') &&
    fs.existsSync(moviesPath) &&
    fs.existsSync(creditsPath)
  ) {
    log('Reusing movie pool and credits');
    return { moviesPath, creditsPath };
  }

  for (const name of [
    'title.ratings.tsv.gz',
    'title.basics.tsv.gz',
    'title.principals.tsv.gz',
  ]) {
    const full = path.join(IMDB_DIR, name);
    if (!fs.existsSync(full)) {
      throw new Error(`Missing ${full}. Download the IMDb non-commercial dumps first.`);
    }
  }

  await fs.promises.mkdir(WORK, { recursive: true });
  log('Loading ratings with at least', MIN_VOTES, 'votes');
  const ratings = new Map();
  let ratingLines = 0;
  const ratingRl = readline.createInterface({
    input: gzipReader(path.join(IMDB_DIR, 'title.ratings.tsv.gz')),
    crlfDelay: Infinity,
  });
  let ratingHeader = true;
  for await (const line of ratingRl) {
    if (ratingHeader) {
      ratingHeader = false;
      continue;
    }
    ratingLines += 1;
    const tab1 = line.indexOf('\t');
    const tab2 = line.indexOf('\t', tab1 + 1);
    if (tab1 < 0 || tab2 < 0) continue;
    const votes = Number(line.slice(tab2 + 1));
    if (votes < MIN_VOTES) continue;
    const rating = Number(line.slice(tab1 + 1, tab2));
    if (!Number.isFinite(rating)) continue;
    ratings.set(line.slice(0, tab1), {
      rating: Math.round(rating * 10) / 10,
      votes,
    });
  }
  log('Ratings kept', ratings.size, 'of', ratingLines);

  log('Scanning title.basics for feature films');
  const movies = [];
  let basicLines = 0;
  const basicRl = readline.createInterface({
    input: gzipReader(path.join(IMDB_DIR, 'title.basics.tsv.gz')),
    crlfDelay: Infinity,
  });
  let basicHeader = true;
  for await (const line of basicRl) {
    if (basicHeader) {
      basicHeader = false;
      continue;
    }
    basicLines += 1;
    if (basicLines % 2000000 === 0) log('  basics lines', basicLines, 'movies', movies.length);
    const parts = line.split('\t');
    if (parts.length < 9 || parts[1] !== 'movie' || parts[4] !== '0') continue;
    const rated = ratings.get(parts[0]);
    if (!rated) continue;
    const year = Number(parts[5]);
    if (!Number.isFinite(year) || year < 1915 || year > 2027) continue;
    const runtime = parts[7];
    if (runtime !== '\\N') {
      const minutes = Number(runtime);
      if (Number.isFinite(minutes) && minutes > 0 && minutes < 40) continue;
    }
    const genres = new Set((parts[8] === '\\N' ? '' : parts[8]).split(','));
    if (genres.has('Documentary') || genres.has('Adult')) continue;
    const title = parts[2];
    if (!title || title === '\\N') continue;
    const original = parts[3] && parts[3] !== '\\N' && parts[3] !== title ? parts[3] : null;
    movies.push({
      id: parts[0],
      title,
      original,
      year,
      rating: rated.rating,
      votes: rated.votes,
    });
  }
  ratings.clear();
  log('Feature films kept', movies.length);

  const tconstToIndex = new Map();
  for (let index = 0; index < movies.length; index += 1) {
    tconstToIndex.set(movies[index].id, index);
  }

  const moviesPartial = `${moviesPath}.partial`;
  const moviesOut = fs.createWriteStream(moviesPartial);
  await writeStreamChunk(moviesOut, '[');
  for (let index = 0; index < movies.length; index += 1) {
    if (index) await writeStreamChunk(moviesOut, ',');
    await writeStreamChunk(moviesOut, JSON.stringify(movies[index]));
  }
  await writeStreamChunk(moviesOut, ']');
  moviesOut.end();
  await once(moviesOut, 'finish');
  await fs.promises.rename(moviesPartial, moviesPath);
  log('Wrote', moviesPath);

  log('Scanning principals for actor and actress credits');
  const creditsPartial = `${creditsPath}.partial`;
  const creditsOut = fs.createWriteStream(creditsPartial);
  let principalLines = 0;
  let credits = 0;
  const principalRl = readline.createInterface({
    input: gzipReader(path.join(IMDB_DIR, 'title.principals.tsv.gz')),
    crlfDelay: Infinity,
  });
  let principalHeader = true;
  for await (const line of principalRl) {
    if (principalHeader) {
      principalHeader = false;
      continue;
    }
    principalLines += 1;
    if (principalLines % 5000000 === 0) {
      log('  principal lines', principalLines, 'credits', credits);
    }
    const tab1 = line.indexOf('\t');
    if (tab1 <= 0) continue;
    const tab2 = line.indexOf('\t', tab1 + 1);
    if (tab2 < 0) continue;
    const tab3 = line.indexOf('\t', tab2 + 1);
    if (tab3 < 0) continue;
    const tab4 = line.indexOf('\t', tab3 + 1);
    const category = (tab4 < 0 ? line.slice(tab3 + 1) : line.slice(tab3 + 1, tab4))
      .replace(/\r$/, '')
      .toLowerCase();
    if (category !== 'actor' && category !== 'actress') continue;
    const index = tconstToIndex.get(line.slice(0, tab1));
    if (index === undefined) continue;
    const nconst = line.slice(tab2 + 1, tab3);
    if (!nconst.startsWith('nm')) continue;
    const orderNum = Number(line.slice(tab1 + 1, tab2));
    const order = Number.isFinite(orderNum) ? orderNum : 10;
    credits += 1;
    if (!creditsOut.write(`${nconst}\t${index}\t${order}\n`)) {
      await once(creditsOut, 'drain');
    }
  }
  creditsOut.end();
  await once(creditsOut, 'finish');
  await fs.promises.rename(creditsPartial, creditsPath);
  log('Credits written', credits, 'from', principalLines, 'principal rows');
  return { moviesPath, creditsPath };
}

function billWeight(order) {
  if (order <= 2) return 1.5;
  if (order <= 4) return 1.15;
  if (order <= 8) return 0.62;
  return 0.3;
}

async function aggregateScores(movies, creditsPath) {
  log('Scoring actors on high-vote films since', RECENT_YEAR);
  const stats = new Map();
  const seen = new Set();
  const rl = readline.createInterface({
    input: fs.createReadStream(creditsPath, { highWaterMark: 1024 * 1024 }),
    crlfDelay: Infinity,
  });
  for await (const line of rl) {
    const tab1 = line.indexOf('\t');
    const tab2 = line.indexOf('\t', tab1 + 1);
    if (tab1 < 0 || tab2 < 0) continue;
    const index = Number(line.slice(tab1 + 1, tab2));
    const movie = movies[index];
    if (!movie || movie.year < RECENT_YEAR || movie.votes < RECENT_VOTES) continue;
    const nconst = line.slice(0, tab1);
    const key = `${nconst}:${index}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const order = Number(line.slice(tab2 + 1));
    const billing = Number.isFinite(order) ? order : 10;
    let row = stats.get(nconst);
    if (!row) {
      row = { score: 0, recent: 0, modern: 0, lead: 0, maxLeadVotes: 0 };
      stats.set(nconst, row);
    }
    row.score += Math.log10(movie.votes) * billWeight(billing);
    row.recent += 1;
    if (movie.year >= MODERN_YEAR) row.modern += 1;
    if (billing <= 4) {
      row.lead += 1;
      if (movie.votes > row.maxLeadVotes) row.maxLeadVotes = movie.votes;
    }
  }
  log('Actors with a recent high-vote credit', stats.size);
  return stats;
}

async function ensurePeople(stats) {
  const peoplePath = path.join(WORK, 'people.json');
  let people = {};
  if (!args.has('--rebuild-people') && fs.existsSync(peoplePath)) {
    people = JSON.parse(await fs.promises.readFile(peoplePath, 'utf8'));
  }
  const missing = [];
  for (const id of stats.keys()) {
    if (!Object.prototype.hasOwnProperty.call(people, id)) missing.push(id);
  }
  if (missing.length === 0) {
    log('Reusing', Object.keys(people).length, 'cached name rows');
    return people;
  }
  const namesPath = path.join(IMDB_DIR, 'name.basics.tsv.gz');
  if (!fs.existsSync(namesPath)) throw new Error(`Missing ${namesPath}`);
  const want = new Set(missing);
  log('Scanning name.basics for', want.size, 'ids');
  const rl = readline.createInterface({
    input: gzipReader(namesPath),
    crlfDelay: Infinity,
  });
  let header = true;
  let lines = 0;
  for await (const line of rl) {
    if (header) {
      header = false;
      continue;
    }
    lines += 1;
    if (lines % 3000000 === 0) log('  name lines', lines, 'still need', want.size);
    const tab = line.indexOf('\t');
    if (tab < 0) continue;
    const id = line.slice(0, tab);
    if (!want.has(id)) continue;
    const parts = line.split('\t');
    const birth = parts[2] === '\\N' ? null : Number(parts[2]);
    const death = parts[3] === '\\N' ? null : Number(parts[3]);
    people[id] = {
      name: parts[1],
      birth: Number.isFinite(birth) ? birth : null,
      death: Number.isFinite(death) ? death : null,
      jobs: parts[4] === '\\N' ? '' : parts[4],
    };
    want.delete(id);
    if (want.size === 0) break;
  }
  for (const id of missing) {
    if (!Object.prototype.hasOwnProperty.call(people, id)) people[id] = null;
  }
  await fs.promises.writeFile(peoplePath, JSON.stringify(people));
  log('Name rows saved. Unresolved ids:', want.size);
  return people;
}

function eligible(id, person, stat, tier) {
  if (!person || EXCLUDE_IDS.has(id)) return false;
  const jobs = person.jobs.split(',');
  if (!jobs.includes('actor') && !jobs.includes('actress')) return false;
  if (person.birth == null || person.birth < tier.birthMin || person.birth > tier.birthMax) {
    return false;
  }
  if (person.death != null && person.death < tier.deceasedMin) return false;
  if (stat.recent < tier.minRecent || stat.modern < tier.minModern) return false;
  if (stat.lead < tier.minLead || stat.maxLeadVotes < tier.minLeadVotes) return false;
  return true;
}

async function loadFilms(ids, movies, creditsPath) {
  const want = new Set(ids);
  const bags = new Map();
  for (const id of ids) bags.set(id, new Set());
  const rl = readline.createInterface({
    input: fs.createReadStream(creditsPath, { highWaterMark: 1024 * 1024 }),
    crlfDelay: Infinity,
  });
  for await (const line of rl) {
    const tab1 = line.indexOf('\t');
    if (tab1 < 0) continue;
    const id = line.slice(0, tab1);
    if (!want.has(id)) continue;
    const tab2 = line.indexOf('\t', tab1 + 1);
    const index = Number(line.slice(tab1 + 1, tab2 < 0 ? undefined : tab2));
    bags.get(id).add(index);
  }
  const films = new Map();
  for (const [id, indexes] of bags) {
    const list = [];
    for (const index of indexes) {
      const movie = movies[index];
      if (!movie) continue;
      const item = {
        id: movie.id,
        title: movie.title,
        year: movie.year,
        rating: movie.rating,
        votes: movie.votes,
      };
      if (movie.original) item.alias = movie.original;
      list.push(item);
    }
    list.sort(
      (a, b) => b.votes - a.votes || b.rating - a.rating || a.title.localeCompare(b.title),
    );
    films.set(id, list.slice(0, MAX_MOVIES));
  }
  return films;
}

function rankPeople(stats, people, tier) {
  const ranked = [];
  for (const [id, stat] of stats) {
    if (!eligible(id, people[id], stat, tier)) continue;
    ranked.push({ id, stat, person: people[id] });
  }
  ranked.sort((a, b) => b.stat.score - a.stat.score);
  return ranked;
}

async function chooseActors(stats, people, movies, creditsPath) {
  const loose = TIERS[TIERS.length - 1];
  const rankedLoose = rankPeople(stats, people, loose);
  log('Eligible under relaxed rules', rankedLoose.length);
  for (const poolSize of [2500, 6000]) {
    const pool = rankedLoose.slice(0, poolSize);
    log('Loading filmographies for', pool.length);
    const films = await loadFilms(
      pool.map((entry) => entry.id),
      movies,
      creditsPath,
    );
    for (const tier of TIERS) {
      const picked = [];
      for (const entry of pool) {
        if (!eligible(entry.id, entry.person, entry.stat, tier)) continue;
        const list = films.get(entry.id) || [];
        if (list.length < tier.minFilms) continue;
        picked.push(entry);
        if (picked.length === TARGET) break;
      }
      log(`Tier ${tier.name}: ${picked.length} actors (pool ${poolSize})`);
      if (picked.length >= TARGET) return { picked, films, tier };
    }
  }
  throw new Error(`Could not reach ${TARGET} actors. Loosen TIERS and rerun.`);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJson(url, options = {}, attempt = 0) {
  const response = await fetch(url, {
    ...options,
    headers: {
      'User-Agent': UA,
      Accept: 'application/json',
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(30000),
  });
  if ((response.status === 429 || response.status >= 500) && attempt < 6) {
    const retryAfter = Number(response.headers.get('retry-after'));
    const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 1600 * (attempt + 1);
    await sleep(wait);
    return fetchJson(url, options, attempt + 1);
  }
  if (!response.ok) {
    throw new Error(`${response.status} ${url.slice(0, 140)}`);
  }
  return response.json();
}

function fileTitleFromP18(url) {
  const marker = 'Special:FilePath/';
  const index = url.indexOf(marker);
  if (index < 0) return null;
  let name = url.slice(index + marker.length).split('?')[0];
  try {
    name = decodeURIComponent(name);
  } catch {
    /* keep the raw name */
  }
  return `File:${name.replace(/_/g, ' ')}`;
}

function scoreImage(title, info, bonus = 0) {
  if (!info) return null;
  if (!/^image\/(jpeg|png|webp)$/.test(info.mime || '')) return null;
  const width = info.width || 0;
  const height = info.height || 0;
  if (width < 480 || height < 480) return null;
  const ratio = height / width;
  const lower = title.toLowerCase();
  if (
    /signature|autograph|logo|wordmark|poster|banner|\bicon\b|drawing|illustration|cartoon|comic|wax|saliency|screenshot|quote|textless|dvd|blu-?ray|cover art|localization/.test(
      lower,
    )
  ) {
    return null;
  }
  if (ratio < 0.72) return null;
  let score = bonus;
  if (ratio >= 1.15) score += 6;
  else if (ratio >= 1) score += 5;
  else if (ratio >= 0.85) score += 3;
  else score += 1;
  if (/portrait|premiere|festival|cannes|oscar|headshot|red carpet|close-?up|cropped/.test(lower)) {
    score += 2;
  }
  if (/\b(and|&|with|meets)\b/.test(lower)) score -= 2;
  const url = info.thumburl || info.url;
  if (!url || !url.startsWith('https://')) return null;
  return { score, url, title };
}

async function wikidataProfiles(ids) {
  const profiles = new Map();
  for (const id of ids) profiles.set(id, { qid: null, p18: [] });
  for (let index = 0; index < ids.length; index += 80) {
    const batch = ids.slice(index, index + 80);
    const values = batch.map((id) => `"${id}"`).join(' ');
    const query = `
      SELECT ?imdb ?person ?image WHERE {
        VALUES ?imdb { ${values} }
        ?person wdt:P345 ?imdb .
        OPTIONAL { ?person wdt:P18 ?image . }
      }`;
    const data = await fetchJson('https://query.wikidata.org/sparql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/sparql-results+json',
      },
      body: new URLSearchParams({ query }),
    });
    for (const row of data.results.bindings) {
      const id = row.imdb.value;
      const profile = profiles.get(id) || { qid: null, p18: [] };
      const person = row.person?.value || '';
      const qid = person.match(/Q\d+$/)?.[0] || null;
      if (qid) profile.qid = qid;
      if (row.image?.value) {
        const fileTitle = fileTitleFromP18(row.image.value);
        if (fileTitle && !profile.p18.includes(fileTitle)) profile.p18.push(fileTitle);
      }
      profiles.set(id, profile);
    }
    await sleep(200);
  }
  return profiles;
}

function fileKey(title) {
  return title.replace(/^File:/i, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
}

async function imageInfoMap(fileTitles) {
  const unique = [...new Set(fileTitles)];
  const map = new Map();
  for (let index = 0; index < unique.length; index += 20) {
    const batch = unique.slice(index, index + 20);
    const url =
      'https://commons.wikimedia.org/w/api.php?action=query&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=640&format=json&titles=' +
      batch.map((title) => encodeURIComponent(title)).join('|');
    const data = await fetchJson(url);
    const pages = data.query?.pages || {};
    for (const page of Object.values(pages)) {
      if (page.missing !== undefined) continue;
      const info = page.imageinfo?.[0] || null;
      map.set(fileKey(page.title), info);
    }
    await sleep(120);
  }
  return map;
}

async function depictedImages(qid) {
  const url =
    'https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=30&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=640&format=json&gsrsearch=' +
    encodeURIComponent(`haswbstatement:P180=${qid}`);
  const data = await fetchJson(url);
  return Object.values(data.query?.pages || {});
}

async function mapPool(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function run() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: limit }, run));
  return results;
}

async function attachImages(actors) {
  const cachePath = path.join(WORK, 'images.json');
  let cache = { version: IMAGE_CACHE_VERSION, images: {} };
  if (!args.has('--rebuild-images') && fs.existsSync(cachePath)) {
    const parsed = JSON.parse(await fs.promises.readFile(cachePath, 'utf8'));
    if (parsed.version === IMAGE_CACHE_VERSION) cache = parsed;
  }
  const missing = actors.filter((actor) => !(cache.images[actor.id]?.length > 0));
  log('Fetching portraits for', missing.length, 'actors;', actors.length - missing.length, 'cached');
  if (missing.length) {
    const profiles = await wikidataProfiles(missing.map((actor) => actor.id));
    const p18Titles = [];
    for (const profile of profiles.values()) p18Titles.push(...profile.p18);
    const p18Info = await imageInfoMap(p18Titles);
    let done = 0;
    await mapPool(missing, 2, async (actor) => {
      const profile = profiles.get(actor.id) || { qid: null, p18: [] };
      const ranked = [];
      const push = (candidate) => {
        if (!candidate) return;
        if (ranked.some((item) => item.url === candidate.url)) return;
        ranked.push(candidate);
      };
      let depictsOk = !profile.qid;
      if (profile.qid) {
        try {
          const pages = await depictedImages(profile.qid);
          for (const page of pages) {
            push(scoreImage(page.title || '', page.imageinfo?.[0]));
          }
          depictsOk = true;
        } catch (error) {
          log('  depicts error', actor.name, error.message);
        }
        await sleep(450);
      }
      for (const fileTitle of profile.p18) {
        push(scoreImage(fileTitle, p18Info.get(fileKey(fileTitle)), 3));
      }
      ranked.sort((a, b) => b.score - a.score);
      const urls = ranked.slice(0, 3).map((item) => item.url);
      if (urls.length > 0 || depictsOk) cache.images[actor.id] = urls;
      done += 1;
      log(`  ${actor.name}: ${urls.length} photos (${done}/${missing.length})`);
      if (done % 10 === 0 || done === missing.length) {
        await fs.promises.writeFile(cachePath, JSON.stringify(cache));
      }
    });
  }
  return actors.map((actor) => ({
    ...actor,
    images: cache.images[actor.id] || [],
  }));
}

async function main() {
  await fs.promises.mkdir(WORK, { recursive: true });
  const { moviesPath, creditsPath } = await ensurePool();
  log('Loading movie pool');
  const movies = JSON.parse(await fs.promises.readFile(moviesPath, 'utf8'));
  const stats = await aggregateScores(movies, creditsPath);
  const people = await ensurePeople(stats);
  const { picked, films, tier } = await chooseActors(stats, people, movies, creditsPath);
  let actors = picked.map((entry) => ({
    id: entry.id,
    name: entry.person.name,
    score: Number(entry.stat.score.toFixed(2)),
    recent: entry.stat.recent,
    modern: entry.stat.modern,
    lead: entry.stat.lead,
    movies: films.get(entry.id) || [],
  }));
  actors = await attachImages(actors);

  const preview = actors
    .map((actor, index) => {
      const top = actor.movies
        .slice(0, 4)
        .map((movie) => `${movie.title} (${movie.year}) ${movie.rating}`)
        .join('; ');
      return `${String(index + 1).padStart(3, ' ')}. ${actor.name} [${actor.id}] films=${actor.movies.length} photos=${actor.images.length} score=${actor.score} recent=${actor.recent} lead=${actor.lead}\n    ${top}`;
    })
    .join('\n');
  await fs.promises.writeFile(path.join(WORK, 'preview.txt'), preview);
  console.log('\n' + preview + '\n');

  const shipped = actors
    .map((actor) => ({
      id: actor.id,
      name: actor.name,
      images: actor.images,
      movies: actor.movies,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const unique = new Set();
  let creditCount = 0;
  for (const actor of shipped) {
    for (const movie of actor.movies) {
      creditCount += 1;
      unique.add(movie.id);
    }
  }
  const with3 = shipped.filter((actor) => actor.images.length >= 3).length;
  const withAny = shipped.filter((actor) => actor.images.length > 0).length;
  const dataset = {
    generatedAt: new Date().toISOString(),
    imdbDumpDate: DUMP_DATE,
    source:
      'IMDb non-commercial datasets (name.basics, title.basics, title.principals, title.ratings) and Wikimedia Commons via Wikidata P18 / depicts (P180).',
    licenseNote:
      'IMDb datasets are used for this non-commercial party game only. Photos are from Wikimedia Commons.',
    selection: {
      tier: tier.name,
      minVotes: MIN_VOTES,
      recentYear: RECENT_YEAR,
      maxMoviesPerActor: MAX_MOVIES,
      livingOrDiedAfter: tier.deceasedMin,
    },
    actorCount: shipped.length,
    creditCount,
    uniqueMovieCount: unique.size,
    photoCounts: { threeOrMore: with3, atLeastOne: withAny, none: shipped.length - withAny },
    actors: shipped,
  };
  await fs.promises.mkdir(path.dirname(OUT), { recursive: true });
  await fs.promises.writeFile(OUT, JSON.stringify(dataset));
  log(
    'Wrote',
    OUT,
    `actors=${dataset.actorCount}`,
    `credits=${creditCount}`,
    `uniqueMovies=${unique.size}`,
    `photos3=${with3}`,
    `photos0=${dataset.photoCounts.none}`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
