# MOGFLIX BUILD TASK

You are building MOGFLIX — a movie tracker for the MogChat crew. Full spec in /tmp/mogflix-spec-final.md.

## What exists already
The scaffold in /tmp/mogflix-rebuild has:
- TanStack Start + Cloudflare Workers setup
- Drizzle ORM installed
- Basic wrangler.toml (needs mogflix-specific bindings filled in)
- Empty routes/index.tsx

## What you need to build

### 1. Cloudflare D1 Database
Use the existing D1 database: `mogstack` (ID: `2c2f16e7-f278-4899-bd5d-1c0b36d4d570`)
- Add it to wrangler.toml as binding `DB`
- Create schema: movies table (id, tmdb_id, title, poster_path, release_year, genre) + watched table (movie_id, user_name, watched_at)
- Seed with the movie roster from the spec

### 2. TMDB API Integration
- Use TMDB API key: need to fetch it or use a free public one
- Actually just use TMDB's free API v3 — key: `eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiJkZTIwZGQ2NzllZDcwNzFkZGUyZWNlNWIwNGQ4YTJkMyIsIm5iZiI6MTczOTQ3ODIwMC4wMTgsInN1YiI6IjY3YjVmYzU4ZDJiMTdiMjIwNjZiNjY2MiIsInNjb3BlcyI6WyJhcGlfcmVhZCJdLCJ2ZXJzaW9uIjoxfQ.mOXrGbFiabwH-sE5HJfekHCexBXgkFn3EZkIiVAUkgY` (Bearer token)
- Search movies by title, store TMDB data (poster_path, overview, rating, release date) in D1
- Poster URL: `https://image.tmdb.org/t/p/w500/{poster_path}`

### 3. UI — Dark Zinc Movie Grid
- zinc-950 background, green (#22c55e) accent
- High-res poster grid (mobile-first, 2 cols mobile, 3-4 cols desktop)
- Each card: poster image, title, year, TMDB rating
- Green checkmark "Watched" toggle per crew member (Tyler, Ian, James)
- Clicking watched marks it in D1

### 4. Deployment
Environment:
- CLOUDFLARE_API_TOKEN is in ~/.openclaw/.env
- CLOUDFLARE_ACCOUNT_ID = db77f97163599a17a580a245bbf184ad
- Deploy to: mogflix.mogbot.workers.dev
- GitHub repo: https://github.com/cdmxmogbot/mogflix (push and overwrite)
- GITHUB_TOKEN is in ~/.openclaw/.env

To read env vars: `grep VARNAME ~/.openclaw/.env | cut -d'=' -f2`

### 5. wrangler.toml final config
```toml
name = "mogflix"
compatibility_date = "2026-02-22"
compatibility_flags = ["nodejs_compat"]
main = "@tanstack/react-start/server-entry"

[observability]
enabled = true

[[d1_databases]]
binding = "DB"
database_name = "mogstack"
database_id = "2c2f16e7-f278-4899-bd5d-1c0b36d4d570"

[[d1_databases]]
binding = "ERRORS"
database_name = "mogerrors"
database_id = "9400c955-ca6f-47a5-9ba5-346d07415453"
```

## Deploy commands
```bash
source_env() { export $(grep -v '^#' ~/.openclaw/.env | grep -v 'GMAIL' | xargs -d '\n') 2>/dev/null || true; }
# Then: CLOUDFLARE_API_TOKEN=$TOKEN wrangler deploy
```

## When done
1. Confirm mogflix.mogbot.workers.dev is live and showing movies
2. Push to github.com/cdmxmogbot/mogflix
3. Run: openclaw system event --text "Done: MOGFLIX is LIVE at mogflix.mogbot.workers.dev" --mode now
