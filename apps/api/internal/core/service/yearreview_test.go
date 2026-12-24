package service_test

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/mariusgassen/homeloom/apps/api/internal/adapter/memory"
	"github.com/mariusgassen/homeloom/apps/api/internal/core/domain"
)

var newYearsMorning = time.Date(2027, 1, 1, 11, 0, 0, 0, time.UTC)

// at moves the fixture's clock, keeping its chronicler.
func (f *momentFixture) at(now time.Time, c *memory.Chronicler) {
	f.now = now
	f.reset()
	if c != nil {
		f.moments.WithChronicler(f.store, c)
	}
}

// year fills 2026 with six shared entries (five moments, one line), and what must stay hidden: a
// private moment and line of bob's, a private one of alice's and a letter of alice's that opens in
// March 2027.
func (f *momentFixture) year(t *testing.T) {
	t.Helper()
	f.at(time.Date(2026, 12, 31, 12, 0, 0, 0, time.UTC), nil)
	for _, m := range []struct{ day, text string }{
		{"2026-02-03", "Snow in the park"}, {"2026-08-02", "Lake day"}, {"2026-08-09", "Pizza night"},
		{"2026-08-20", "The long drive"}, {"2026-12-24", "Candles"},
	} {
		f.create(t, f.alice, domain.KindMoment, domain.MomentFields{Text: m.text, Day: day(m.day), Visibility: domain.VisibilityShared})
	}
	f.create(t, f.alice, domain.KindGratitude, domain.MomentFields{Text: "Bob's soup", Visibility: domain.VisibilityShared})
	f.create(t, f.bob, domain.KindGratitude, domain.MomentFields{Text: "bob-secret-line", Visibility: domain.VisibilityPrivate})
	f.create(t, f.bob, domain.KindMoment, domain.MomentFields{Text: "bob-secret", Day: day("2026-05-01"), Visibility: domain.VisibilityPrivate})
	f.create(t, f.alice, domain.KindMoment, domain.MomentFields{Text: "alice-secret", Day: day("2026-05-02"), Visibility: domain.VisibilityPrivate})
	opens := time.Date(2027, 3, 1, 0, 0, 0, 0, time.UTC)
	f.create(t, f.alice, domain.KindMoment, domain.MomentFields{Text: "sealed-letter", Day: day("2026-06-01"), Visibility: domain.VisibilityReveal, RevealAt: &opens})
	// Neither the year before nor New Year's Day belongs to 2026.
	f.create(t, f.alice, domain.KindMoment, domain.MomentFields{Text: "last-year", Day: day("2025-12-31"), Visibility: domain.VisibilityShared})
	f.at(newYearsMorning, nil)
	f.create(t, f.alice, domain.KindMoment, domain.MomentFields{Text: "next-year", Day: day("2027-01-01"), Visibility: domain.VisibilityShared})
}

func (f *momentFixture) review(t *testing.T, u domain.User, lang string) domain.YearReview {
	t.Helper()
	r, err := f.moments.YearReview(context.Background(), u, f.household, 0, lang)
	if err != nil {
		t.Fatal(err)
	}
	return r
}

func TestYearReviewKeepsPrivateAndSealedOut(t *testing.T) {
	f := newMomentFixture(t)
	f.year(t)
	c := &memory.Chronicler{Text: "What a year."}
	f.at(newYearsMorning, c)

	// Everyone gets the same, their own private things left out too.
	for _, u := range []domain.User{f.alice, f.bob} {
		r := f.review(t, u, "en")
		if r.Year != 2026 || r.Moments != 5 || r.Thanks != 1 || r.Quiet || r.Text != "en: What a year." || !r.Busiest.Equal(day("2026-08-01")) {
			t.Fatalf("%s: %+v", u.Name, r)
		}
		if len(r.Highlights) != 5 || r.Highlights[0].Text != "Snow in the park" || len(r.Gratitude) != 1 || r.Gratitude[0].Text != "Bob's soup" {
			t.Fatalf("%s: highlights %+v, gratitude %+v", u.Name, r.Highlights, r.Gratitude)
		}
		for _, hidden := range []string{"secret", "sealed-letter", "last-year", "next-year"} {
			if s := fmt.Sprintf("%+v %+v", r, c.Briefs); strings.Contains(s, hidden) {
				t.Errorf("%s: %q got out: %s", u.Name, hidden, s)
			}
		}
	}
	if len(c.Briefs) != 1 || c.Briefs[0].Entries[0].Author != "alice" || c.Briefs[0].Moments != 5 || len(c.Briefs[0].Entries) != 6 {
		t.Fatalf("written once, for both: %+v", c.Briefs)
	}

	// Once the letter opens it belongs to the year.
	f.at(time.Date(2027, 3, 2, 0, 0, 0, 0, time.UTC), c)
	if r := f.review(t, f.bob, "en"); r.Moments != 6 || len(c.Briefs) != 2 {
		t.Fatalf("opened letter: %+v, %d briefs", r, len(c.Briefs))
	}
}

func TestYearReviewRules(t *testing.T) {
	ctx := context.Background()
	f := newMomentFixture(t)
	f.year(t)
	if _, err := f.moments.YearReview(ctx, f.eve, f.household, 2026, "en"); !errors.Is(err, domain.ErrNotFound) {
		t.Fatalf("non-member: want ErrNotFound, got %v", err)
	}
	if _, err := f.moments.ReviewYear(ctx, f.eve, f.household); !errors.Is(err, domain.ErrNotFound) {
		t.Fatalf("non-member: want ErrNotFound, got %v", err)
	}
	for _, year := range []int{2027, 2028, -1} {
		if _, err := f.moments.YearReview(ctx, f.alice, f.household, year, "en"); !errors.Is(err, domain.ErrInvalid) {
			t.Fatalf("%d: want ErrInvalid, got %v", year, err)
		}
	}
	for _, c := range []struct {
		now  time.Time
		want int
	}{
		{time.Date(2026, 12, 31, 23, 59, 0, 0, time.UTC), 0},
		{time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC), 2026},
		{time.Date(2027, 1, 31, 23, 0, 0, 0, time.UTC), 2026},
		{time.Date(2027, 2, 1, 0, 0, 0, 0, time.UTC), 0},
	} {
		f.at(c.now, nil)
		if got, err := f.moments.ReviewYear(ctx, f.bob, f.household); err != nil || got != c.want {
			t.Errorf("review year at %s: %d, %v, want %d", c.now, got, err, c.want)
		}
	}
}

func TestYearReviewText(t *testing.T) {
	ctx := context.Background()
	f := newMomentFixture(t)
	f.year(t)

	// Without an LLM, and with one that is down, there is everything but the text.
	if r := f.review(t, f.alice, "de"); r.Text != "" || r.Moments != 5 {
		t.Fatalf("no LLM: %+v", r)
	}
	c := &memory.Chronicler{Text: "One.", Down: true}
	f.at(newYearsMorning, c)
	if r := f.review(t, f.alice, "de"); r.Text != "" || r.Moments != 5 {
		t.Fatalf("LLM down: %+v", r)
	}
	// It is asked again the next time, then the text stays, one per language.
	c.Down = false
	if r := f.review(t, f.alice, "de"); r.Text != "de: One." {
		t.Fatalf("LLM back: %q", r.Text)
	}
	c.Text = "Two."
	if r := f.review(t, f.bob, "de"); r.Text != "de: One." {
		t.Fatalf("kept: %q", r.Text)
	}
	if r := f.review(t, f.bob, "en"); r.Text != "en: Two." {
		t.Fatalf("other language: %q", r.Text)
	}

	// A moment made private later is out of the kept text as well, also while the LLM is down.
	lake := f.review(t, f.alice, "de").Highlights[1]
	if _, err := f.moments.Update(ctx, f.alice, lake.ID, domain.MomentFields{Text: lake.Text, Day: lake.Day, Visibility: domain.VisibilityPrivate}); err != nil {
		t.Fatal(err)
	}
	c.Down = true
	if r := f.review(t, f.bob, "de"); r.Text != "" || r.Moments != 4 {
		t.Fatalf("stale text shown: %+v", r)
	}
	c.Down = false
	if r := f.review(t, f.bob, "de"); r.Text != "de: Two." {
		t.Fatalf("written again: %q", r.Text)
	}
}

func TestYearReviewWithLittle(t *testing.T) {
	f := newMomentFixture(t)
	c := &memory.Chronicler{Text: "Made up."}
	f.at(newYearsMorning, c)
	if r := f.review(t, f.alice, "en"); !r.Quiet || r.Moments+r.Thanks != 0 || len(r.Highlights) != 0 || r.Text != "" {
		t.Fatalf("empty year: %+v", r)
	}

	// Only private things: nothing to announce, not even to their author.
	f.create(t, f.bob, domain.KindMoment, domain.MomentFields{Text: "Mine", Day: day("2026-05-01"), Visibility: domain.VisibilityPrivate})
	if y, err := f.moments.ReviewYear(context.Background(), f.bob, f.household); err != nil || y != 0 {
		t.Fatalf("only private: %d, %v", y, err)
	}
	if got := f.notified(t); len(got) != 0 {
		t.Fatalf("only private, yet notified: %v", got)
	}

	f.create(t, f.alice, domain.KindMoment, domain.MomentFields{Text: "Lake", Day: day("2026-08-02"), Visibility: domain.VisibilityShared})
	f.at(newYearsMorning, c)
	if r := f.review(t, f.bob, "en"); !r.Quiet || r.Moments != 1 || len(r.Highlights) != 1 || r.Text != "" || !r.Busiest.IsZero() {
		t.Fatalf("one moment: %+v", r)
	}
	if len(c.Briefs) != 0 {
		t.Fatalf("the LLM was asked about too little: %+v", c.Briefs)
	}
}

func TestYearReviewNotification(t *testing.T) {
	f := newMomentFixture(t)
	f.year(t)
	f.at(newYearsMorning.Add(-time.Minute), nil)
	if got := f.notified(t); len(got) != 0 {
		t.Fatalf("too early: %v", got)
	}
	f.at(newYearsMorning, nil)
	got := f.notified(t)
	if !slices.Equal(got["alice"], []string{"push.year_review"}) || !slices.Equal(got["bob"], []string{"push.year_review"}) {
		t.Fatalf("New Year's morning: %v", got)
	}
	f.at(newYearsMorning.AddDate(0, 0, 1), nil)
	if got := f.notified(t); len(got) != 0 {
		t.Fatalf("once a year: %v", got)
	}

	// An API that was down on New Year's Day catches up within the week, not later.
	for _, c := range []struct {
		day  int
		want int
	}{{8, 0}, {7, 2}} {
		f := newMomentFixture(t)
		f.year(t)
		f.at(time.Date(2027, 1, c.day, 12, 0, 0, 0, time.UTC), nil)
		if got := f.notified(t); len(got) != c.want {
			t.Errorf("first run on the %dth: %v", c.day, got)
		}
	}
}

func TestYearReviewPicks(t *testing.T) {
	ctx := context.Background()
	f := newMomentFixture(t)
	f.at(time.Date(2026, 12, 31, 12, 0, 0, 0, time.UTC), nil)
	var liked domain.Moment
	for i := range 20 {
		liked = f.create(t, f.alice, domain.KindMoment, domain.MomentFields{Text: fmt.Sprint("June ", i), Day: day("2026-06-10"), Visibility: domain.VisibilityShared})
	}
	if _, err := f.moments.React(ctx, f.bob, liked.ID, "❤️"); err != nil {
		t.Fatal(err)
	}
	for m := 1; m <= 3; m++ {
		f.create(t, f.bob, domain.KindMoment, domain.MomentFields{Text: "Early", Day: time.Date(2026, time.Month(m), 1, 0, 0, 0, 0, time.UTC), Visibility: domain.VisibilityShared})
	}
	f.at(newYearsMorning, nil)
	r := f.review(t, f.bob, "en")
	if len(r.Highlights) != 6 || r.Highlights[2].Text != "Early" || !slices.ContainsFunc(r.Highlights, func(m domain.Moment) bool { return m.ID == liked.ID }) {
		t.Fatalf("every month and the liked one: %+v", r.Highlights)
	}
}
