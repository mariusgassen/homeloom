import { useTranslation } from "react-i18next";
import { Navigate, useNavigate, useParams } from "react-router";
import type { HouseholdDetail, User, YearReview } from "../api/client";
import { dayOf, useYearReview } from "../moments";
import { Button } from "../ui/Button";
import { Empty } from "../ui/Empty";
import { Icon } from "../ui/Icon";
import { ListRow } from "../ui/ListRow";
import { Mark } from "../ui/Mark";
import { Screen } from "./Screen";
import { useHome } from "./Tabs";
import { MomentVideo, usePeople } from "./Timeline";

// How much of a moment the text without an LLM quotes.
const quoteLength = 120;

// The household's look back at a finished year: a written text, then a few moments and thank-yous.
export function YearReviewPage() {
  const year = Number(useParams().year);
  const { household, me } = useHome();
  if (!Number.isInteger(year) || year < 2000 || year > 9999) return <Navigate to="/us" replace />;
  return <Review key={year} year={year} household={household} me={me} />;
}

function Review({ year, household, me }: { year: number; household: HouseholdDetail; me: User }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { review, error } = useYearReview(household.id, year);
  const people = usePeople(household, me);
  const plainText = usePlainText(household);
  const day = new Intl.DateTimeFormat(i18n.language, { day: "numeric", month: "long" });
  const nothing = review && review.moments + review.thanks === 0;

  return (
    <Screen
      title={t("yearReview.title", { year })}
      back={
        <Button variant="plain" size="sm" className="back" onClick={() => navigate("/us")}>
          <span className="back-icon">
            <Icon name="chevron" size="sm" />
          </span>
          {t("tabs.us")}
        </Button>
      }
    >
      {error && (
        <p className="callout error" role="alert">
          {error.message ?? t("moments.failed")}
        </p>
      )}
      {!review && !error && (
        <section className="hl-empty" role="status">
          <Mark size={40} progress={1} weaving />
          <p className="callout muted">{t("yearReview.writing")}</p>
        </section>
      )}
      {nothing && <Empty title={t("yearReview.empty.title", { year })}>{t("yearReview.empty.body")}</Empty>}
      {review && !nothing && (
        <>
          <section className="review-text">
            <div className="hl-weave hl-weave-open" aria-hidden />
            {(review.text?.split("\n\n") ?? plainText(review)).map((p, i) => (
              <p className="body" key={i}>
                {p}
              </p>
            ))}
          </section>
          {review.highlights.length > 0 && (
            <section className="group">
              <h2 className="label group-title">{t("yearReview.highlights")}</h2>
              {review.highlights.map((m) => (
                <article className="hl-card" key={m.id}>
                  <div className="hl-eyebrow">{`${people.name(m.authorId)} · ${day.format(dayOf(m))}`}</div>
                  {m.photoUrl && <img className="moment-photo" src={m.photoUrl} alt="" loading="lazy" />}
                  {m.videoUrl && <MomentVideo src={m.videoUrl} />}
                  <p className="review-line">{m.text}</p>
                </article>
              ))}
            </section>
          )}
          {review.gratitude.length > 0 && (
            <section className="group">
              <h2 className="label group-title">{t("yearReview.gratitude")}</h2>
              <div className="hl-list">
                {review.gratitude.map((m) => (
                  <ListRow key={m.id} leading={people.avatar(m.authorId)} title={m.text} subtitle={day.format(dayOf(m))} />
                ))}
              </div>
            </section>
          )}
          <p className="caption muted">{t("yearReview.privacy")}</p>
        </>
      )}
    </Screen>
  );
}

// The year told from its numbers and a few quotes, for when no LLM wrote it.
function usePlainText(household: HouseholdDetail) {
  const { t, i18n } = useTranslation();
  const day = new Intl.DateTimeFormat(i18n.language, { day: "numeric", month: "long" });
  const month = new Intl.DateTimeFormat(i18n.language, { month: "long" });
  const quote = (text = "") => {
    const chars = [...text.replace(/\s+/g, " ")];
    return chars.length > quoteLength ? `${chars.slice(0, quoteLength).join("").trimEnd()}…` : chars.join("");
  };
  return (r: YearReview) => {
    if (r.quiet) return [t("yearReview.quiet", { year: r.year })];
    const kinds = r.moments === 0 ? "thanks" : r.thanks === 0 ? "moments" : "both";
    const counts = { year: r.year, moments: t("moments.count.moments", { count: r.moments }), thanks: t("moments.count.thanks", { count: r.thanks }) };
    const opening = [t(`yearReview.plain.${kinds}`, counts)];
    if (r.busiestMonth) {
      const [y, mo] = r.busiestMonth.split("-").map(Number);
      opening.push(t("yearReview.plain.busiest", { month: month.format(new Date(y ?? 0, (mo ?? 1) - 1, 1)) }));
    }
    const out = [opening.join(" ")];
    const first = r.highlights[0];
    const last = r.highlights.length > 1 ? r.highlights.at(-1) : undefined;
    if (first) out.push(t("yearReview.plain.first", { date: day.format(dayOf(first)), text: quote(first.text) }));
    if (last) out.push(t("yearReview.plain.last", { date: day.format(dayOf(last)), text: quote(last.text) }));
    const line = r.gratitude.at(-1);
    const name = household.members.find((m) => m.user.id === line?.authorId)?.user.name;
    if (line && name) out.push(t("yearReview.plain.gratitude", { name, date: day.format(dayOf(line)), text: quote(line.text) }));
    return out;
  };
}
