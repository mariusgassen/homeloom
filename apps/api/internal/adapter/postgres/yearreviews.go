package postgres

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/mariusgassen/homeloom/apps/api/internal/adapter/postgres/sqlcgen"
	"github.com/mariusgassen/homeloom/apps/api/internal/core/domain"
)

func (s *Store) YearReviewText(ctx context.Context, householdID uuid.UUID, year int, lang, fingerprint string) (string, error) {
	text, err := s.q.GetYearReviewText(ctx, sqlcgen.GetYearReviewTextParams{
		HouseholdID: householdID, Year: int32(year), Lang: lang, Fingerprint: fingerprint, //nolint:gosec // a calendar year
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return "", domain.ErrNotFound
	}
	return text, err
}

func (s *Store) SaveYearReviewText(ctx context.Context, householdID uuid.UUID, year int, lang, fingerprint, text string) (string, error) {
	return s.q.SaveYearReviewText(ctx, sqlcgen.SaveYearReviewTextParams{
		HouseholdID: householdID, Year: int32(year), Lang: lang, Fingerprint: fingerprint, Text: text, //nolint:gosec // a calendar year
	})
}
