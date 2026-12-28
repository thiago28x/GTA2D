CREATE TABLE IF NOT EXISTS translation_overrides (
  id text NOT NULL,
  locale text NOT NULL CHECK (locale IN ('pt', 'es', 'it')),
  value text NOT NULL,
  revision integer NOT NULL CHECK (revision >= 1),
  PRIMARY KEY (id, locale)
);
