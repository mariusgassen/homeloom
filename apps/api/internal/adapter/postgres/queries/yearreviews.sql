-- name: GetYearReviewText :one
SELECT text FROM year_reviews
WHERE household_id = @household_id AND year = @year AND lang = @lang AND fingerprint = @fingerprint;

-- name: SaveYearReviewText :one
-- Two people opening it at once both write one; the first with a fingerprint stays, so they read the same.
INSERT INTO year_reviews (household_id, year, lang, fingerprint, text)
VALUES (@household_id, @year, @lang, @fingerprint, @text)
ON CONFLICT (household_id, year, lang) DO UPDATE SET
    text = CASE WHEN year_reviews.fingerprint = EXCLUDED.fingerprint THEN year_reviews.text ELSE EXCLUDED.text END,
    fingerprint = EXCLUDED.fingerprint
RETURNING text;
