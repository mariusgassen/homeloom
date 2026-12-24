-- +goose Up
-- The written look back at a year, one per language. fingerprint says which moments it was written
-- from; once they differ, the text is no longer shown and is written again.
CREATE TABLE year_reviews (
    household_id uuid NOT NULL REFERENCES households (id) ON DELETE CASCADE,
    year         integer NOT NULL,
    lang         text NOT NULL,
    fingerprint  text NOT NULL,
    text         text NOT NULL,
    PRIMARY KEY (household_id, year, lang)
);

-- +goose Down
DROP TABLE year_reviews;
