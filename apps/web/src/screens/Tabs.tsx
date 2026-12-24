import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router";
import type { Entry, HouseholdDetail, Moment, Question, TonightPick, User } from "../api/client";
import { completeChore, dueToday as choreDueToday, useChores } from "../chores";
import { dueToday, useEntries } from "../entries";
import { giftHorizonDays, useGifts } from "../gifts";
import { nextDays, useMealPlan } from "../meals";
import { nextBill, useBalance, useMoney, useStanding } from "../money";
import { nextTrip, useTrips, useTripDates } from "../trips";
import { dayOf, today, useResurfaced, useTimeline } from "../moments";
import { useSession } from "../session";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Empty } from "../ui/Empty";
import { Icon } from "../ui/Icon";
import { ListRow } from "../ui/ListRow";
import { CallButton } from "./Call";
import { choreAvatar, useChoreDay } from "./Chores";
import { useWishes } from "../wishes";
import { EntrySheet } from "./EntrySheet";
import { Gifts, useInDays } from "./Gifts";
import { useWhen } from "./Lists";
import { MomentSheet } from "./MomentSheet";
import { AskForm, QuestionCard, useQuestions } from "./questions";
import { Screen } from "./Screen";
import { Gratitude, Timeline, usePeople } from "./Timeline";
import { usePickedBy, useTonight } from "./Watch";

export function useHome() {
  const { session } = useSession();
  if (session.state !== "signedIn" || !session.household) throw new Error("tab without a household");
  return { me: session.user, household: session.household };
}

// Today shows the question still waiting for you, or else the newest one.
function TodayQuestion({ household, me }: { household: HouseholdDetail; me: User }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { questions, replace } = useQuestions(household.id);
  if (!questions) return null;
  const open = questions.find((q) => !q.revealed && !q.answers.some((a) => a.userId === me.id));
  const q = open ?? questions[0];
  if (!q) {
    return (
      <Card
        eyebrow={<span>{t("today.question.eyebrow")}</span>}
        title={t("today.question.title")}
        footer={
          <Button size="sm" variant="secondary" onClick={() => navigate("/us?show=questions")}>
            {t("questions.askSend")}
          </Button>
        }
      >
        {t("today.question.body")}
      </Card>
    );
  }
  return <QuestionCard question={q} household={household} me={me} eyebrow={t("today.question.eyebrow")} onChange={replace} />;
}

export function Today() {
  const { t, i18n } = useTranslation();
  const { household, me } = useHome();
  const [adding, setAdding] = useState(false);
  const [generation, setGeneration] = useState(0);
  const date = new Intl.DateTimeFormat(i18n.language, { weekday: "long", day: "numeric", month: "long" }).format(new Date());
  return (
    <Screen title={t("tabs.today")} overline={date} add={{ label: t("entries.add"), onClick: () => setAdding(true) }}>
      <Greeting household={household} me={me} />
      <NextUp key={generation} household={household} />
      <TodayGifts household={household} />
      <TodayChores household={household} me={me} />
      <TodayQuestion household={household} me={me} />
      <Dinner household={household} />
      <TodayMoment household={household} me={me} />
      {adding && (
        <EntrySheet
          household={household}
          me={me}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            setGeneration((g) => g + 1);
          }}
        />
      )}
    </Screen>
  );
}

// The part of the day, for the greeting.
function partOfDay(hour: number) {
  if (hour < 5) return "night";
  if (hour < 12) return "morning";
  if (hour < 18) return "afternoon";
  return hour < 22 ? "evening" : "night";
}

// A warm hello to the two of you, rather than a heading over a list.
function Greeting({ household, me }: { household: HouseholdDetail; me: User }) {
  const { t } = useTranslation();
  const first = me.name.trim().split(/\s+/)[0] ?? me.name;
  const partner = household.members.find((m) => m.user.id !== me.id)?.user;
  return (
    <section className="today-hello">
      <h2 className="title">{t(`today.hello.${partOfDay(new Date().getHours())}`, { name: first })}</h2>
      {partner && <p className="callout muted">{t("today.hello.together", { name: partner.name })}</p>}
    </section>
  );
}

// When an entry happens today, for ordering: events by their start, reminders by when they're due.
const happensAt = (e: Entry) => new Date((e.kind === "event" ? e.startsAt : e.dueAt) ?? 0).getTime();

// The next thing today, large, and the rest of the day small beneath it. Each opens in Lists.
function NextUp({ household }: { household: HouseholdDetail }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { entries } = useEntries(household.id);
  const { span, moment } = useWhen();
  if (!entries) return null;
  const now = new Date();
  const [next, ...rest] = entries.filter((e) => dueToday(e, now)).sort((a, b) => happensAt(a) - happensAt(b));
  if (!next) {
    return (
      <div className="today-clear">
        <Icon name="check" />
        <span className="callout">{t("today.next.clear")}</span>
      </div>
    );
  }
  const when = (e: Entry) => (e.kind === "event" ? span(e) : e.dueAt && moment(e.dueAt));
  const open = (e: Entry) => navigate(`/lists?entry=${e.id}`);
  const shown = rest.slice(0, 3);
  return (
    <section className="today-next" aria-label={t("today.next.eyebrow")}>
      <button type="button" className="today-next-main" onClick={() => open(next)}>
        <span className="today-next-icon">
          <Icon name={next.kind === "event" ? "calendar" : "bell"} />
        </span>
        <span className="today-next-text">
          <span className="label today-next-eyebrow">{t("today.next.eyebrow")}</span>
          <span className="headline">{next.text}</span>
          <span className="caption">{when(next)}</span>
        </span>
      </button>
      {shown.length > 0 && (
        <ul className="today-later">
          {shown.map((e) => (
            <li key={e.id}>
              <button type="button" onClick={() => open(e)}>
                <span className="today-later-text">{e.text}</span>
                <span className="caption">{when(e)}</span>
              </button>
            </li>
          ))}
          {rest.length > shown.length && (
            <li>
              <button type="button" className="today-later-more" onClick={() => navigate("/lists")}>
                {t("today.next.more", { count: rest.length - shown.length })}
              </button>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}

// The next birthday of someone in the household, when it is near: how many days away, and how many
// of your own ideas there are for it, one tap from them. Only your own ideas are ever counted.
function TodayGifts({ household }: { household: HouseholdDetail }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { gifts } = useGifts(household.id);
  const inDays = useInDays();
  const next = gifts?.people.find((p) => p.days !== undefined && p.days <= giftHorizonDays);
  if (!next || next.days === undefined) return null;
  return (
    <button type="button" className="today-tile today-gifts" onClick={() => navigate("/us?show=gifts")}>
      <span className="today-tile-icon">
        <Icon name="gift" />
      </span>
      <span className="today-tile-text">
        <span className="label">{t("today.gifts.eyebrow")}</span>
        <span className="headline">{`${next.user.name} · ${inDays(next.days)}`}</span>
        <span className="caption muted">{next.ideas > 0 ? t("today.gifts.ideas", { count: next.ideas }) : t("today.gifts.ideasNone")}</span>
      </span>
      <Icon name="chevron" size="sm" />
    </button>
  );
}

// The chores on for today, yours first, each ticked off right here. When nothing is due today,
// one tap to the list shows what's coming up next (or invites you to set chores up).
function TodayChores({ household, me }: { household: HouseholdDetail; me: User }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { chores, reload } = useChores(household.id);
  const [error, setError] = useState<string | null>(null);
  const when = useChoreDay();
  if (!chores) return null;
  const mine = (id?: string) => (id === me.id ? 0 : id ? 2 : 1);
  const due = chores.filter(choreDueToday).sort((a, b) => mine(a.assigneeId) - mine(b.assigneeId));
  if (due.length === 0) {
    const next = [...chores].sort((a, b) => a.dueOn.localeCompare(b.dueOn) || mine(a.assigneeId) - mine(b.assigneeId))[0];
    const who = next?.assigneeId
      ? next.assigneeId === me.id
        ? t("chores.me")
        : household.members.find((m) => m.user.id === next.assigneeId)?.user.name
      : undefined;
    return (
      <button type="button" className="today-tile today-chores" onClick={() => navigate("/chores")}>
        <span className="today-tile-icon">
          <Icon name="check" />
        </span>
        <span className="today-tile-text">
          <span className="label">{t("chores.title")}</span>
          <span className="headline">{next ? next.title : t("today.chores.setUp")}</span>
          {next && <span className="caption muted">{[when(next), who].filter(Boolean).join(" · ")}</span>}
        </span>
        <Icon name="chevron" size="sm" />
      </button>
    );
  }
  const shown = due.slice(0, 5);
  return (
    <section className="group" aria-label={t("today.chores.eyebrow")}>
      <div className="today-chores-head">
        <h2 className="label group-title">{t("today.chores.eyebrow")}</h2>
        <Button variant="plain" size="sm" onClick={() => navigate("/chores")}>
          {due.length > shown.length ? t("today.chores.more", { count: due.length - shown.length }) : t("today.chores.all")}
        </Button>
      </div>
      {error && (
        <p className="callout error" role="alert">
          {error}
        </p>
      )}
      <div className="hl-list">
        {shown.map((c) => (
          <div className="entry-row" key={c.id}>
            <button
              type="button"
              className="tick"
              role="checkbox"
              aria-checked={false}
              aria-label={c.title}
              onClick={async () => {
                const err = await completeChore(household.id, c);
                setError(err === null ? null : err || t("chores.failed"));
                reload();
              }}
            />
            <ListRow title={c.title} subtitle={when(c)} trailing={choreAvatar(household, c.assigneeId)} onClick={() => navigate("/chores")} />
          </div>
        ))}
      </div>
    </section>
  );
}

// Dinner shows what's planned for tonight, one tap from its recipe; else an invitation to pick
// something together, one tap from ideas.
function Dinner({ household }: { household: HouseholdDetail }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { meals } = useMealPlan(household.id, nextDays(1));
  const meal = meals && Object.values(meals)[0];
  if (meal) {
    return (
      <button type="button" className="today-tile today-dinner" onClick={() => navigate(`/cook/${meal.recipe.slug}`)}>
        {meal.recipe.imageUrl ? (
          <img className="today-tile-photo" src={meal.recipe.imageUrl} alt="" loading="lazy" />
        ) : (
          <span className="today-tile-icon">
            <Icon name="cook" />
          </span>
        )}
        <span className="today-tile-text">
          <span className="label">{t("today.dinner.eyebrow")}</span>
          <span className="headline">{meal.recipe.name}</span>
          {meal.recipe.totalTime && <span className="caption muted">{meal.recipe.totalTime}</span>}
        </span>
        <Icon name="chevron" size="sm" />
      </button>
    );
  }
  return (
    <button type="button" className="today-tile today-dinner" onClick={() => navigate("/cook")}>
      <span className="today-tile-icon">
        <Icon name="cook" />
      </span>
      <span className="today-tile-text">
        <span className="label">{t("today.dinner.eyebrow")}</span>
        <span className="headline">{t("today.dinner.title")}</span>
      </span>
      <Icon name="chevron" size="sm" />
    </button>
  );
}

// A film or a show for tonight, one tap from the libraries and a surprise pick; once someone
// picked, what it is and who chose it.
function Watch({ household }: { household: HouseholdDetail }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pick } = useTonight(household.id);
  if (pick) return <WatchPicked pick={pick} />;
  return (
    <button type="button" className="today-tile today-watch" onClick={() => navigate("/watch")}>
      <span className="today-tile-icon">
        <Icon name="film" />
      </span>
      <span className="today-tile-text">
        <span className="label">{t("today.watch.eyebrow")}</span>
        <span className="headline">{t("today.watch.title")}</span>
      </span>
      <Icon name="chevron" size="sm" />
    </button>
  );
}

// A few ideas for an evening out or in, one tap away.
function DateNightTile() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <button type="button" className="today-tile today-date" onClick={() => navigate("/date-night")}>
      <span className="today-tile-icon">
        <Icon name="heart" />
      </span>
      <span className="today-tile-text">
        <span className="label">{t("today.dateNight.eyebrow")}</span>
        <span className="headline">{t("today.dateNight.title")}</span>
      </span>
      <Icon name="chevron" size="sm" />
    </button>
  );
}

function WatchPicked({ pick }: { pick: TonightPick }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const by = usePickedBy(pick);
  return (
    <button type="button" className="today-tile today-watch" onClick={() => navigate("/watch")}>
      <span className="today-tile-icon">
        <Icon name="film" />
      </span>
      <span className="today-tile-text">
        <span className="label">{t("watch.tonight.eyebrow")}</span>
        <span className="headline">{pick.name}</span>
        {by && <span className="caption muted">{by}</span>}
      </span>
      <Icon name="chevron" size="sm" />
    </button>
  );
}

// One tap to the list of things to watch, read and visit some day.
function Someday() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <button type="button" className="today-tile today-bucket" onClick={() => navigate("/bucket")}>
      <span className="today-tile-icon">
        <Icon name="heart" />
      </span>
      <span className="today-tile-text">
        <span className="label">{t("today.bucket.eyebrow")}</span>
        <span className="headline">{t("today.bucket.title")}</span>
      </span>
      <Icon name="chevron" size="sm" />
    </button>
  );
}

// Where the two of you stand with money, one tap from what was spent.
function Money({ household, me }: { household: HouseholdDetail; me: User }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { balance } = useBalance(household.id);
  const standing = useStanding(household, me.id);
  const money = useMoney();
  const { entries } = useEntries(household.id, "reminder");
  const { moment } = useWhen();
  const bill = entries && nextBill(entries);
  return (
    <button type="button" className="today-tile today-money" onClick={() => navigate("/money")}>
      <span className="today-tile-icon">
        <Icon name="wallet" />
      </span>
      <span className="today-tile-text">
        <span className="label">{t("today.money.eyebrow")}</span>
        <span className="headline">{balance ? standing(balance) : t("today.money.title")}</span>
        {bill?.bill && bill.dueAt && (
          <span className="caption muted">{t("today.money.bill", { name: bill.text, amount: money(bill.bill.cents), when: moment(bill.dueAt) })}</span>
        )}
      </span>
      <Icon name="chevron" size="sm" />
    </button>
  );
}

// The trip coming up next, or a nudge to start planning one.
function TodayTrip({ household }: { household: HouseholdDetail }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { trips } = useTrips(household.id);
  const dates = useTripDates();
  const trip = trips && nextTrip(trips);
  return (
    <button type="button" className="today-tile today-trips" onClick={() => navigate(trip ? `/trips/${trip.id}` : "/trips")}>
      <span className="today-tile-icon">
        <Icon name="suitcase" />
      </span>
      <span className="today-tile-text">
        <span className="label">{t("today.trips.eyebrow")}</span>
        <span className="headline">{trip ? trip.name : t("today.trips.title")}</span>
        {trip && <span className="caption muted">{[trip.destination, dates(trip)].filter(Boolean).join(" · ")}</span>}
      </span>
      <Icon name="chevron" size="sm" />
    </button>
  );
}

// The most wanted wish of the two of you, one tap from the whole list.
function Wishlist({ household }: { household: HouseholdDetail }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { wishes } = useWishes(household.id);
  const top = wishes?.find((w) => !w.gotAt);
  return (
    <button type="button" className="today-tile today-wishes" onClick={() => navigate("/wishes")}>
      {top?.photoUrl ? (
        <img className="today-tile-photo" src={top.photoUrl} alt="" loading="lazy" />
      ) : (
        <span className="today-tile-icon">
          <Icon name="sofa" />
        </span>
      )}
      <span className="today-tile-text">
        <span className="label">{t("today.wishes.eyebrow")}</span>
        <span className="headline">{top ? top.title : t("today.wishes.title")}</span>
      </span>
      <Icon name="chevron" size="sm" />
    </button>
  );
}

// Something shared from your story: this day in an earlier year, a thank-you from a while ago,
// and today's one-line gratitude right on Today.
function TodayMoment({ household, me }: { household: HouseholdDetail; me: User }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [savedInline, setSavedInline] = useState(false);
  const resurfaced = useResurfaced(household.id, 0);
  const { months, reload } = useTimeline(household.id);
  const people = usePeople(household, me);
  const memory = resurfaced?.onThisDay.find((m) => !m.sealed);
  const thanks = resurfaced?.gratitude;
  const author = (id: string) => household.members.find((m) => m.user.id === id)?.user.name ?? "";
  const current = months?.[0]?.month === today().slice(0, 7);
  const todays = current ? (months?.[0]?.moments.filter((m) => m.kind === "gratitude" && m.day === today()) ?? []) : [];
  const mine = todays.find((m) => m.authorId === me.id);
  const showGratitude = (!memory && !thanks?.text) || (current && !mine) || savedInline;
  return (
    <>
      {memory ? (
        <button type="button" className="today-memory" onClick={() => navigate("/us")}>
          {memory.photoUrl && <img src={memory.photoUrl} alt="" loading="lazy" />}
          <span className="today-memory-text">
            <span className="label">{t("moments.onThisDay", { year: dayOf(memory).getFullYear() })}</span>
            {memory.text && <span className="body">{memory.text}</span>}
          </span>
        </button>
      ) : (
        thanks?.text && (
          <button type="button" className="today-tile today-thanks" onClick={() => navigate("/us")}>
            <span className="today-tile-icon">
              <Icon name="heart" />
            </span>
            <span className="today-tile-text">
              <span className="label">{t(thanks.authorId === me.id ? "moments.gratefulMe" : "moments.grateful", { name: author(thanks.authorId) })}</span>
              <span className="body">{thanks.text}</span>
            </span>
          </button>
        )
      )}
      {showGratitude && (
        <Gratitude
          key={mine?.updatedAt ?? "new"}
          householdId={household.id}
          me={me}
          lines={todays}
          people={people}
          onSaved={() => {
            setSavedInline(true);
            reload();
          }}
        />
      )}
    </>
  );
}

const usTabs = ["moments", "questions", "together", "gifts"] as const;

export function Us() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { household, me } = useHome();
  const [sheet, setSheet] = useState<Moment | "new" | null>(null);
  const [generation, setGeneration] = useState(0);
  const tab = usTabs.find((k) => k === params.get("show")) ?? "moments";
  return (
    <Screen title={t("tabs.us")} action={<CallButton />} add={tab === "moments" ? { label: t("moments.add"), onClick: () => setSheet("new") } : undefined}>
      {household.members.length < 2 && (
        <Card
          tone="sunken"
          title={t("us.alone.title")}
          footer={
            <Button size="sm" onClick={() => navigate("/settings")}>
              {t("invite.create")}
            </Button>
          }
        >
          {t("us.alone.body")}
        </Card>
      )}
      <div className="segmented" role="tablist" aria-label={t("tabs.us")}>
        {usTabs.map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setParams({ show: k }, { replace: true })}>
            {t(`us.tabs.${k}`)}
          </button>
        ))}
      </div>
      {tab === "moments" && <Timeline key={generation} household={household} me={me} month={params.get("month") ?? undefined} onOpen={setSheet} />}
      {tab === "questions" && <Questions household={household} me={me} />}
      {tab === "together" && <Together household={household} />}
      {tab === "gifts" && <Gifts />}
      {sheet && (
        <MomentSheet
          household={household}
          me={me}
          moment={sheet === "new" ? undefined : sheet}
          onClose={() => setSheet(null)}
          onSaved={() => {
            setSheet(null);
            setGeneration((g) => g + 1);
          }}
        />
      )}
    </Screen>
  );
}

function Together({ household }: { household: HouseholdDetail }) {
  return (
    <>
      <DateNightTile />
      <Watch household={household} />
      <TodayTrip household={household} />
      <Wishlist household={household} />
      <Someday />
    </>
  );
}

export function Household() {
  const { t } = useTranslation();
  const { household, me } = useHome();
  return (
    <Screen title={t("tabs.household")}>
      <HouseholdCook household={household} />
      <HouseholdChores household={household} me={me} />
      <Money household={household} me={me} />
      <HouseholdDocuments />
    </Screen>
  );
}

function HouseholdCook({ household }: { household: HouseholdDetail }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { meals } = useMealPlan(household.id, nextDays(1));
  const meal = meals && Object.values(meals)[0];
  return (
    <button type="button" className="today-tile today-dinner" onClick={() => navigate("/cook")}>
      {meal?.recipe.imageUrl ? (
        <img className="today-tile-photo" src={meal.recipe.imageUrl} alt="" loading="lazy" />
      ) : (
        <span className="today-tile-icon">
          <Icon name="cook" />
        </span>
      )}
      <span className="today-tile-text">
        <span className="label">{t("cook.title")}</span>
        <span className="headline">{meal ? meal.recipe.name : t("today.dinner.title")}</span>
        {meal?.recipe.totalTime && <span className="caption muted">{meal.recipe.totalTime}</span>}
      </span>
      <Icon name="chevron" size="sm" />
    </button>
  );
}

function HouseholdChores({ household, me }: { household: HouseholdDetail; me: User }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { chores } = useChores(household.id);
  const mine = (id?: string) => (id === me.id ? 0 : id ? 2 : 1);
  const due = chores?.filter(choreDueToday).sort((a, b) => mine(a.assigneeId) - mine(b.assigneeId)) ?? [];
  const headline = !chores || chores.length === 0 ? t("today.chores.setUp") : due[0] ? due[0].title : t("household.choresDone");
  return (
    <button type="button" className="today-tile today-chores" onClick={() => navigate("/chores")}>
      <span className="today-tile-icon">
        <Icon name="check" />
      </span>
      <span className="today-tile-text">
        <span className="label">{t("chores.title")}</span>
        <span className="headline">{headline}</span>
        {due.length > 1 && <span className="caption muted">{t("today.chores.more", { count: due.length - 1 })}</span>}
      </span>
      <Icon name="chevron" size="sm" />
    </button>
  );
}

function HouseholdDocuments() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <button type="button" className="today-tile today-documents" onClick={() => navigate("/documents")}>
      <span className="today-tile-icon">
        <Icon name="lock" />
      </span>
      <span className="today-tile-text">
        <span className="label">{t("documents.title")}</span>
        <span className="headline">{t("household.documents")}</span>
      </span>
      <Icon name="chevron" size="sm" />
    </button>
  );
}

function Questions({ household, me }: { household: HouseholdDetail; me: User }) {
  const { t, i18n } = useTranslation();
  const { questions, failed, reload, replace } = useQuestions(household.id);
  const day = new Intl.DateTimeFormat(i18n.language, { day: "numeric", month: "long" });
  const asked = (q: Question) => day.format(new Date(q.createdAt));
  return (
    <>
      <AskForm householdId={household.id} onAsked={reload} />
      {failed && (
        <p className="callout error" role="alert">
          {t("questions.failed")}
        </p>
      )}
      {questions?.length === 0 && (
        <Empty title={t("us.title")}>{t("us.body")}</Empty>
      )}
      {questions?.map((q) => (
        <QuestionCard key={q.id} question={q} household={household} me={me} eyebrow={asked(q)} onChange={replace} onRemoved={reload} />
      ))}
    </>
  );
}
