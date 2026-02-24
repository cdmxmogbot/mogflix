import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

export const movies = sqliteTable('movies', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  tmdbId: integer('tmdb_id').notNull().unique(),
  title: text('title').notNull(),
  posterPath: text('poster_path'),
  releaseYear: integer('release_year'),
  genre: text('genre'),
  overview: text('overview'),
  rating: text('rating'),
  createdAt: text('created_at')
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const watched = sqliteTable('watched', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  movieId: integer('movie_id')
    .notNull()
    .references(() => movies.id),
  userName: text('user_name').notNull(),
  watchedAt: text('watched_at')
    .notNull()
    .default(sql`(datetime('now'))`),
});
