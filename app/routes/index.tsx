import { createFileRoute } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { env } from '~/lib/env';
import { useState } from 'react';

// ── Types ──────────────────────────────────────────────
interface MovieRow {
  id: number;
  tmdb_id: number;
  title: string;
  poster_path: string | null;
  release_year: number | null;
  genre: string | null;
  overview: string | null;
  rating: string | null;
}

interface WatchedRow {
  movie_id: number;
  user_name: string;
}

export interface MovieWithWatched {
  id: number;
  tmdbId: number;
  title: string;
  posterPath: string | null;
  releaseYear: number | null;
  genre: string | null;
  overview: string | null;
  rating: string | null;
  watchedBy: string[];
}

interface TmdbMovie {
  id: number;
  title: string;
  poster_path: string | null;
  release_date: string;
  overview: string;
  vote_average: number;
  genre_ids: number[];
}

// ── TMDB ───────────────────────────────────────────────
const TMDB_TOKEN =
  'eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiJkZTIwZGQ2NzllZDcwNzFkZGUyZWNlNWIwNGQ4YTJkMyIsIm5iZiI6MTczOTQ3ODIwMC4wMTgsInN1YiI6IjY3YjVmYzU4ZDJiMTdiMjIwNjZiNjY2MiIsInNjb3BlcyI6WyJhcGlfcmVhZCJdLCJ2ZXJzaW9uIjoxfQ.mOXrGbFiabwH-sE5HJfekHCexBXgkFn3EZkIiVAUkgY';

async function searchTmdb(query: string): Promise<TmdbMovie | undefined> {
  const url = `https://api.themoviedb.org/3/search/movie?query=${encodeURIComponent(query)}&language=en-US&page=1`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${TMDB_TOKEN}`, Accept: 'application/json' },
  });
  if (!res.ok) return undefined;
  const data = (await res.json()) as { results: TmdbMovie[] };
  return data.results[0];
}

function posterUrl(path: string | null): string {
  if (!path) return 'https://placehold.co/500x750/18181b/71717a?text=No+Poster';
  // Full URLs (Amazon/other CDN) pass through directly; TMDB paths get base URL prepended
  if (path.startsWith('http')) return path;
  return `https://image.tmdb.org/t/p/w500${path}`;
}

// ── Server Functions ───────────────────────────────────
const getMovies = createServerFn({ method: 'GET' }).handler(
  async (): Promise<MovieWithWatched[]> => {
    try {
      const moviesResult = await env.DB.prepare('SELECT * FROM movies ORDER BY id').all<MovieRow>();
      const watchedResult = await env.DB.prepare('SELECT * FROM watched').all<WatchedRow>();

      return moviesResult.results.map((m) => ({
        id: m.id,
        tmdbId: m.tmdb_id,
        title: m.title,
        posterPath: m.poster_path,
        releaseYear: m.release_year,
        genre: m.genre,
        overview: m.overview,
        rating: m.rating,
        watchedBy: watchedResult.results
          .filter((w) => w.movie_id === m.id)
          .map((w) => w.user_name),
      }));
    } catch (err) {
      console.error('getMovies error', err);
      return [];
    }
  },
);

const toggleWatched = createServerFn({ method: 'POST' }).handler(
  async ({ data }: { data: { movieId: number; userName: string } }): Promise<{ watched: boolean }> => {
    const existing = await env.DB.prepare(
      'SELECT id FROM watched WHERE movie_id = ? AND user_name = ?',
    )
      .bind(data.movieId, data.userName)
      .first();

    if (existing) {
      await env.DB.prepare('DELETE FROM watched WHERE movie_id = ? AND user_name = ?')
        .bind(data.movieId, data.userName)
        .run();
      return { watched: false };
    }

    await env.DB.prepare(
      "INSERT INTO watched (movie_id, user_name, watched_at) VALUES (?, ?, datetime('now'))",
    )
      .bind(data.movieId, data.userName)
      .run();
    return { watched: true };
  });

const seedMovies = createServerFn({ method: 'POST' }).handler(
  async (): Promise<{ seeded: number }> => {
    const MOVIE_LIST = [
      'Sicario',
      'More Than A Game',
      'No Country for Old Men',
      'Casino Royale 2006',
      'Quantum of Solace',
      'Skyfall',
      'Spectre',
      'No Time to Die',
      'Pulp Fiction',
      'Once Upon a Time in Hollywood',
      'Inglourious Basterds',
      'Ex Machina',
    ];

    let seeded = 0;

    for (const title of MOVIE_LIST) {
      try {
        const existing = await env.DB.prepare(
          'SELECT id FROM movies WHERE title = ?',
        )
          .bind(title)
          .first();
        if (existing) continue;

        const tmdb = await searchTmdb(title);
        if (!tmdb) {
          await env.DB.prepare(
            "INSERT INTO movies (tmdb_id, title, created_at) VALUES (0, ?, datetime('now'))",
          )
            .bind(title)
            .run();
          seeded++;
          continue;
        }

        const year = tmdb.release_date
          ? parseInt(tmdb.release_date.substring(0, 4), 10)
          : null;

        await env.DB.prepare(
          "INSERT INTO movies (tmdb_id, title, poster_path, release_year, genre, overview, rating, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))",
        )
          .bind(
            tmdb.id,
            tmdb.title,
            tmdb.poster_path,
            year,
            tmdb.genre_ids.join(','),
            tmdb.overview,
            String(tmdb.vote_average),
          )
          .run();
        seeded++;
      } catch (err) {
        console.error('Failed to seed movie:', title, err);
      }
    }

    return { seeded };
  },
);

// ── Crew ───────────────────────────────────────────────
const CREW = ['Tyler', 'Ian', 'James'] as const;

// ── Route ──────────────────────────────────────────────
export const Route = createFileRoute('/')({
  loader: () => getMovies(),
  component: Home,
  headers: () => ({
    // Serve stale immediately, revalidate in background — 5 min fresh, 1 hour stale
    'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600',
  }),
});

function Home(): React.ReactElement {
  const initialMovies = Route.useLoaderData();
  const [movieList, setMovieList] = useState<MovieWithWatched[]>(initialMovies);
  const [seeding, setSeeding] = useState(false);

  async function handleSeed(): Promise<void> {
    setSeeding(true);
    try {
      await seedMovies();
      const fresh = await getMovies();
      setMovieList(fresh);
    } finally {
      setSeeding(false);
    }
  }

  async function handleToggle(movieId: number, userName: string): Promise<void> {
    setMovieList((prev) =>
      prev.map((m) => {
        if (m.id !== movieId) return m;
        const isWatched = m.watchedBy.includes(userName);
        return {
          ...m,
          watchedBy: isWatched
            ? m.watchedBy.filter((u) => u !== userName)
            : [...m.watchedBy, userName],
        };
      }),
    );

    try {
      await toggleWatched({ data: { movieId, userName } });
    } catch {
      const fresh = await getMovies();
      setMovieList(fresh);
    }
  }

  return (
    <main style={{ maxWidth: 1200, margin: '0 auto', padding: '24px 16px' }}>
      <header style={{ marginBottom: 32, textAlign: 'center' }}>
        <h1
          style={{
            fontSize: '2.5rem',
            fontWeight: 700,
            color: '#22c55e',
            margin: 0,
            letterSpacing: '-0.02em',
          }}
        >
          MOGFLIX
        </h1>
        <p style={{ color: '#a1a1aa', marginTop: 4, fontSize: '0.875rem' }}>
          MogChat Crew Movie Tracker
        </p>
      </header>

      {movieList.length === 0 && (
        <div style={{ textAlign: 'center', padding: '48px 0' }}>
          <p style={{ color: '#71717a', marginBottom: 16 }}>No movies yet.</p>
          <button
            onClick={() => void handleSeed()}
            disabled={seeding}
            style={{
              background: '#22c55e',
              color: '#09090b',
              border: 'none',
              padding: '12px 24px',
              borderRadius: 8,
              fontSize: '0.875rem',
              fontWeight: 600,
              cursor: seeding ? 'wait' : 'pointer',
              opacity: seeding ? 0.6 : 1,
            }}
          >
            {seeding ? 'Seeding movies...' : 'Seed Movie Collection'}
          </button>
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
          gap: 20,
        }}
      >
        {movieList.map((movie) => (
          <MovieCard
            key={movie.id}
            movie={movie}
            onToggle={(userName) => void handleToggle(movie.id, userName)}
          />
        ))}
      </div>
    </main>
  );
}

function MovieCard({
  movie,
  onToggle,
}: {
  movie: MovieWithWatched;
  onToggle: (userName: string) => void;
}): React.ReactElement {
  return (
    <div
      style={{
        backgroundColor: '#18181b',
        borderRadius: 12,
        overflow: 'hidden',
        border: '1px solid #27272a',
      }}
    >
      <img
        src={posterUrl(movie.posterPath)}
        alt={movie.title}
        style={{
          width: '100%',
          aspectRatio: '2/3',
          objectFit: 'cover',
          display: 'block',
        }}
        loading="lazy"
      />
      <div style={{ padding: '12px 14px 14px' }}>
        <h3
          style={{
            fontSize: '0.9rem',
            fontWeight: 600,
            margin: 0,
            color: '#fafafa',
            lineHeight: 1.3,
          }}
        >
          {movie.title}
        </h3>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            marginTop: 4,
            fontSize: '0.75rem',
            color: '#a1a1aa',
          }}
        >
          {movie.releaseYear != null && <span>{movie.releaseYear}</span>}
          {movie.rating != null && (
            <span
              style={{
                background: '#22c55e22',
                color: '#22c55e',
                padding: '1px 6px',
                borderRadius: 4,
                fontWeight: 600,
              }}
            >
              {parseFloat(movie.rating).toFixed(1)}
            </span>
          )}
        </div>
        <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
          {CREW.map((name) => {
            const isWatched = movie.watchedBy.includes(name);
            return (
              <button
                key={name}
                onClick={() => onToggle(name)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '4px 8px',
                  borderRadius: 6,
                  border: isWatched ? '1px solid #22c55e' : '1px solid #3f3f46',
                  background: isWatched ? '#22c55e18' : 'transparent',
                  color: isWatched ? '#22c55e' : '#71717a',
                  fontSize: '0.7rem',
                  fontWeight: 500,
                  cursor: 'pointer',
                  transition: 'all 0.15s',
                  fontFamily: 'inherit',
                }}
              >
                <span>{isWatched ? '\u2714' : '\u25CB'}</span>
                <span>{name}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
