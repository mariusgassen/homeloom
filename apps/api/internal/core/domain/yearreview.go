package domain

import "time"

// YearReview is a household's look back at a finished year. It is made only of what every member
// can read, so it is the same for all of them.
type YearReview struct {
	Year int
	// Moments and Thanks are how many moments and gratitude lines the household shared.
	Moments int
	Thanks  int
	// Quiet means there is too little for a written look back.
	Quiet bool
	// Busiest is the first day of the month with the most of both; zero when Quiet.
	Busiest time.Time
	// Highlights and Gratitude are a few of the moments and gratitude lines, oldest first.
	Highlights []Moment
	Gratitude  []Moment
	// Text is the look back as the LLM wrote it; empty when Quiet or when it can't be asked.
	Text string
}

// YearBrief is what the LLM gets to write a look back from.
type YearBrief struct {
	Year int
	// Moments and Thanks count the whole year; Entries may be a selection of it.
	Moments int
	Thanks  int
	// Entries are oldest first.
	Entries []YearEntry
}

// YearEntry is one shared moment or gratitude line of a YearBrief.
type YearEntry struct {
	Day    time.Time
	Kind   MomentKind
	Author string
	Text   string
	// Dish is what a meal memory is about, or empty.
	Dish string
}
