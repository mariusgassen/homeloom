package memory

import (
	"context"

	"github.com/google/uuid"

	"github.com/mariusgassen/homeloom/apps/api/internal/core/domain"
)

type yearReviewKey struct {
	householdID uuid.UUID
	year        int
	lang        string
}

type yearReview struct{ fingerprint, text string }

func (s *Store) YearReviewText(_ context.Context, householdID uuid.UUID, year int, lang, fingerprint string) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	r, ok := s.yearReviews[yearReviewKey{householdID, year, lang}]
	if !ok || r.fingerprint != fingerprint {
		return "", domain.ErrNotFound
	}
	return r.text, nil
}

func (s *Store) SaveYearReviewText(_ context.Context, householdID uuid.UUID, year int, lang, fingerprint, text string) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	key := yearReviewKey{householdID, year, lang}
	if r, ok := s.yearReviews[key]; ok && r.fingerprint == fingerprint {
		return r.text, nil
	}
	s.yearReviews[key] = yearReview{fingerprint, text}
	return text, nil
}

// Chronicler stands in for the LLM writing look backs: it answers with Text and keeps what it was
// asked. Set Down to make it unreachable.
type Chronicler struct {
	Text   string
	Down   bool
	Briefs []domain.YearBrief
}

func (c *Chronicler) YearReview(_ context.Context, lang string, b domain.YearBrief) (string, error) {
	c.Briefs = append(c.Briefs, b)
	if c.Down {
		return "", domain.ErrUnavailable
	}
	return lang + ": " + c.Text, nil
}
