package storetest

import (
	"context"
	"errors"
	"testing"

	"github.com/mariusgassen/homeloom/apps/api/internal/core/domain"
	"github.com/mariusgassen/homeloom/apps/api/internal/core/port"
)

// YearReviews: a text is only found for the moments it was written from, the first one written
// from them stays, and other moments replace it.
func YearReviews(t *testing.T, s interface {
	Store
	port.YearReviewRepository
}) {
	ctx := context.Background()
	alice := user(t, s, "Alice")
	m, err := s.Create(ctx, "Home", alice.ID)
	if err != nil {
		t.Fatal(err)
	}
	h := m.Household.ID

	if _, err := s.YearReviewText(ctx, h, 2026, "de", "a"); !errors.Is(err, domain.ErrNotFound) {
		t.Fatalf("nothing kept: want ErrNotFound, got %v", err)
	}
	for _, c := range []struct{ lang, fingerprint, text, want string }{
		{"de", "a", "Euer Jahr", "Euer Jahr"},
		{"de", "a", "Anders", "Euer Jahr"},
		{"en", "a", "Your year", "Your year"},
		{"de", "b", "Neu", "Neu"},
	} {
		if got, err := s.SaveYearReviewText(ctx, h, 2026, c.lang, c.fingerprint, c.text); err != nil || got != c.want {
			t.Fatalf("save %+v: %q, %v", c, got, err)
		}
		if got, err := s.YearReviewText(ctx, h, 2026, c.lang, c.fingerprint); err != nil || got != c.want {
			t.Fatalf("read %+v: %q, %v", c, got, err)
		}
	}
	if _, err := s.YearReviewText(ctx, h, 2026, "de", "a"); !errors.Is(err, domain.ErrNotFound) {
		t.Fatalf("replaced text: want ErrNotFound, got %v", err)
	}
	if got, err := s.YearReviewText(ctx, h, 2026, "en", "a"); err != nil || got != "Your year" {
		t.Fatalf("the other language stays: %q, %v", got, err)
	}
}
