package service

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"time"

	"github.com/google/uuid"

	"github.com/mariusgassen/homeloom/apps/api/internal/core/domain"
)

const (
	// reviewMin is how many shared moments and lines a year needs for a written look back; with
	// fewer there is nothing to tell without making things up.
	reviewMin = 5
	// reviewDays is how many days into January the look back is still announced.
	reviewDays = 7
	// How many moments and gratitude lines a look back shows.
	reviewHighlights = 6
	reviewGratitude  = 4
	// The LLM gets at most reviewEntries moments and lines, each cut to reviewEntryText characters.
	reviewEntries   = 400
	reviewEntryText = 300
)

func (s *Moments) YearReview(ctx context.Context, actor domain.User, householdID uuid.UUID, year int, lang string) (domain.YearReview, error) {
	if _, err := s.households.Role(ctx, householdID, actor.ID); err != nil {
		return domain.YearReview{}, err
	}
	thisYear := s.today().Year()
	if year == 0 {
		year = thisYear - 1
	}
	if year < 1 || year >= thisYear {
		return domain.YearReview{}, fmt.Errorf("%w: the year isn't over", domain.ErrInvalid)
	}
	var ms []domain.Moment
	for month := time.January; month <= time.December; month++ {
		some, err := s.sharedInMonth(ctx, householdID, actor.ID, year, month)
		if err != nil {
			return domain.YearReview{}, err
		}
		ms = append(ms, some...)
	}
	if err := s.attachReactions(ctx, ms); err != nil {
		return domain.YearReview{}, err
	}

	r := domain.YearReview{Year: year, Quiet: len(ms) < reviewMin}
	var moments, thanks []domain.Moment
	var perMonth [13]int
	for _, m := range ms {
		perMonth[m.Day.Month()]++
		if m.Kind == domain.KindGratitude {
			thanks = append(thanks, m)
		} else {
			moments = append(moments, m)
		}
	}
	r.Moments, r.Thanks = len(moments), len(thanks)
	// A month or an author each first, so one busy week or one person doesn't fill the page.
	r.Highlights = pick(moments, reviewHighlights, func(m domain.Moment) any { return m.Day.Month() })
	r.Gratitude = pick(thanks, reviewGratitude, func(m domain.Moment) any { return m.AuthorID })
	if r.Quiet {
		return r, nil
	}
	busiest := time.January
	for month := time.February; month <= time.December; month++ {
		if perMonth[month] > perMonth[busiest] {
			busiest = month
		}
	}
	r.Busiest = time.Date(year, busiest, 1, 0, 0, 0, 0, time.UTC)
	r.Text = s.reviewText(ctx, householdID, r, ms, lang)
	return r, nil
}

func (s *Moments) ReviewYear(ctx context.Context, actor domain.User, householdID uuid.UUID) (int, error) {
	if _, err := s.households.Role(ctx, householdID, actor.ID); err != nil {
		return 0, err
	}
	today := s.today()
	if today.Month() != time.January {
		return 0, nil
	}
	return s.reviewable(ctx, householdID, actor.ID, today.Year()-1)
}

func (s *Moments) notifyYearReview(ctx context.Context, householdID uuid.UUID, u domain.User, _ []domain.Member, newYear time.Time) error {
	year, err := s.reviewable(ctx, householdID, u.ID, newYear.Year()-1)
	if err != nil || year == 0 {
		return err
	}
	s.notify.Notify(ctx, []uuid.UUID{u.ID}, domain.Notification{
		Key: "push.year_review", Args: []any{"year", year}, URL: fmt.Sprintf("/us/year/%d", year), Tag: "year-review",
	})
	return nil
}

// reviewable returns year if the household shared anything in it, else 0.
func (s *Moments) reviewable(ctx context.Context, householdID, viewer uuid.UUID, year int) (int, error) {
	for month := time.December; month >= time.January; month-- {
		ms, err := s.sharedInMonth(ctx, householdID, viewer, year, month)
		if err != nil {
			return 0, err
		}
		if len(ms) > 0 {
			return year, nil
		}
	}
	return 0, nil
}

// sharedInMonth returns what every member can read of the month, oldest first: no private moments
// and no letters that haven't opened, the viewer's own included.
func (s *Moments) sharedInMonth(ctx context.Context, householdID, viewer uuid.UUID, year int, month time.Month) ([]domain.Moment, error) {
	from := time.Date(year, month, 1, 0, 0, 0, 0, time.UTC)
	ms, err := s.moments.ListMoments(ctx, householdID, viewer, from, from.AddDate(0, 1, 0), domain.MaxMomentsPerMonth)
	if err != nil {
		return nil, err
	}
	now := s.now()
	ms = slices.DeleteFunc(ms, func(m domain.Moment) bool { return !openToAll(m, now) })
	slices.Reverse(ms)
	return ms, nil
}

// openToAll reports whether every member can read m now.
func openToAll(m domain.Moment, now time.Time) bool {
	switch m.Visibility {
	case domain.VisibilityShared:
		return true
	case domain.VisibilityReveal:
		return m.RevealAt != nil && !now.Before(*m.RevealAt)
	default:
		return false
	}
}

// reviewText returns the written look back: the kept one if it was written from exactly these
// moments, else a new one. So a moment that is deleted or made private is out of the text at once.
// It is empty when the LLM can't be asked.
func (s *Moments) reviewText(ctx context.Context, householdID uuid.UUID, r domain.YearReview, ms []domain.Moment, lang string) string {
	if s.chronicler == nil || s.reviews == nil {
		return ""
	}
	fingerprint := reviewFingerprint(ms)
	text, err := s.reviews.YearReviewText(ctx, householdID, r.Year, lang, fingerprint)
	if err == nil {
		return text
	}
	if !errors.Is(err, domain.ErrNotFound) {
		slog.WarnContext(ctx, "year review: read text", "err", err)
		return ""
	}
	members, err := s.households.Members(ctx, householdID)
	if err != nil {
		slog.WarnContext(ctx, "year review: list members", "err", err)
		return ""
	}
	names := map[uuid.UUID]string{}
	for _, m := range members {
		names[m.User.ID] = m.User.Name
	}
	brief := domain.YearBrief{Year: r.Year, Moments: r.Moments, Thanks: r.Thanks}
	n := min(len(ms), reviewEntries)
	for i := range n {
		// Past the limit, entries are left out evenly across the year.
		m := ms[i*len(ms)/n]
		brief.Entries = append(brief.Entries, domain.YearEntry{
			Day: m.Day, Kind: m.Kind, Author: names[m.AuthorID], Text: clipText(m.Text, reviewEntryText), Dish: m.RecipeName,
		})
	}
	// Writing takes a while; it goes on when the person leaves, so it is there when they return.
	ctx = context.WithoutCancel(ctx)
	text, err = s.chronicler.YearReview(ctx, lang, brief)
	if err != nil {
		slog.WarnContext(ctx, "year review: write", "err", err)
		return ""
	}
	kept, err := s.reviews.SaveYearReviewText(ctx, householdID, r.Year, lang, fingerprint, text)
	if err != nil {
		slog.WarnContext(ctx, "year review: keep text", "err", err)
		return text
	}
	return kept
}

// reviewFingerprint changes whenever something the text is written from does.
func reviewFingerprint(ms []domain.Moment) string {
	h := sha256.New()
	for _, m := range ms {
		fmt.Fprintf(h, "%s %s %q %q\n", m.ID, m.Day.Format(time.DateOnly), m.Text, m.RecipeName)
	}
	return hex.EncodeToString(h.Sum(nil))
}

// pick chooses up to n moments, oldest first: those with more reactions, then those with a photo,
// taking one per group before a second from any.
func pick(ms []domain.Moment, n int, group func(domain.Moment) any) []domain.Moment {
	ranked := slices.Clone(ms)
	slices.SortStableFunc(ranked, func(a, b domain.Moment) int {
		if d := len(b.Reactions) - len(a.Reactions); d != 0 {
			return d
		}
		switch {
		case a.PhotoAt != nil && b.PhotoAt == nil:
			return -1
		case a.PhotoAt == nil && b.PhotoAt != nil:
			return 1
		}
		return 0
	})
	out := make([]domain.Moment, 0, n)
	for len(out) < n && len(ranked) > 0 {
		taken := map[any]bool{}
		var rest []domain.Moment
		for _, m := range ranked {
			if g := group(m); len(out) < n && !taken[g] {
				taken[g] = true
				out = append(out, m)
			} else {
				rest = append(rest, m)
			}
		}
		ranked = rest
	}
	slices.SortStableFunc(out, func(a, b domain.Moment) int { return a.Day.Compare(b.Day) })
	return out
}
