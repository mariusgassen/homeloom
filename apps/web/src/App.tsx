import { useTranslation } from "react-i18next";
import { useEffect, useMemo, useState } from "react";
import { matchPath, Navigate, Route, Routes, useLocation } from "react-router";
import { CallProvider } from "./call";
import { CallView, GuestCall, IncomingCall } from "./screens/Call";
import { AssistantContext } from "./assistant";
import { Assistant } from "./screens/Assistant";
import { useNotificationLinks } from "./links";
import { Join, pendingInvite } from "./screens/Join";
import { Onboarding } from "./screens/Onboarding";
import { Settings } from "./screens/Settings";
import { RefreshProvider } from "./refresh";
import { Bucket } from "./screens/Bucket";
import { Chores } from "./screens/Chores";
import { Documents } from "./screens/Documents";
import { Wishes } from "./screens/Wishes";
import { Cook, RecipeScreen } from "./screens/Cook";
import { MealRecap } from "./screens/MealRecap";
import { Week, WeekShopping } from "./screens/Week";
import { Home } from "./screens/Home";
import { Lists } from "./screens/Lists";
import { NotePage } from "./screens/NotePage";
import { Household, Today, Us } from "./screens/Tabs";
import { Money } from "./screens/Money";
import { TripPage, Trips } from "./screens/Trips";
import { DateNight } from "./screens/DateNight";
import { Watch } from "./screens/Watch";
import { WatchNight } from "./screens/WatchNight";
import { YearReviewPage } from "./screens/YearReview";
import { Loading, Unavailable, Welcome } from "./screens/Welcome";
import { useSession } from "./session";
import { useDesktop } from "./viewport";
import { TabBar } from "./ui/TabBar";

export function App() {
  const { t } = useTranslation();
  const { session, reload } = useSession();
  const { pathname } = useLocation();
  const linked = matchPath("/join/:code", pathname)?.params.code;
  const guest = matchPath("/guest/:token", pathname)?.params.token;
  const invite = linked ?? pendingInvite.get();
  const [asking, setAsking] = useState(false);
  // Bumped when the assistant may have changed something, so the screen behind it loads again.
  const [generation, setGeneration] = useState(0);
  const assistant = useMemo(() => ({ open: () => setAsking(true) }), []);
  useNotificationLinks();
  const desktop = useDesktop();

  useEffect(() => {
    if (linked) pendingInvite.set(linked);
  }, [linked]);

  // A guest link works for anyone, signed in or not.
  if (guest) {
    return (
      <CallProvider>
        <GuestCall token={guest} />
      </CallProvider>
    );
  }

  switch (session.state) {
    case "loading":
      return <Loading />;
    case "signedOut":
      return <Welcome invited={!!invite} />;
    case "unavailable":
      return <Unavailable onRetry={reload} />;
  }
  if (invite) return <Join code={invite} />;
  if (!session.household) return <Onboarding />;

  return (
    <AssistantContext.Provider value={assistant}>
      <CallProvider>
        <div className="app">
          <RefreshProvider>
            <Routes key={generation}>
              <Route path="/" element={<Today />} />
              <Route path="/household" element={<Household />} />
              <Route path="/cook" element={<Cook />} />
              <Route path="/cook/week" element={<Week />} />
              <Route path="/cook/recap" element={<MealRecap />} />
              <Route path="/cook/week/shopping" element={<WeekShopping />} />
              <Route path="/cook/:slug" element={<RecipeScreen />} />
              <Route path="/us" element={<Us />} />
              <Route path="/us/year/:year" element={<YearReviewPage />} />
              <Route path="/watch" element={<Watch />} />
              <Route path="/watch/night" element={<WatchNight />} />
              <Route path="/date-night" element={<DateNight />} />
              <Route path="/money" element={<Money />} />
              <Route path="/trips" element={<Trips />} />
              <Route path="/trips/:id" element={<TripPage />} />
              <Route path="/lists" element={<Lists />} />
              <Route path="/lists/notes/:id" element={desktop ? <Lists /> : <NotePage />} />
              <Route path="/bucket" element={<Bucket />} />
              <Route path="/chores" element={<Chores />} />
              <Route path="/gifts" element={<Navigate to="/us?show=gifts" replace />} />
              <Route path="/documents" element={<Documents />} />
              <Route path="/wishes" element={<Wishes />} />
              <Route path="/home" element={<Home />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/call/:callId" element={<IncomingCall />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </RefreshProvider>
          <TabBar
            label={t("tabs.label")}
            items={[
              { to: "/", label: t("tabs.today"), icon: "today" },
              { to: "/us", label: t("tabs.us"), icon: "us" },
              { to: "/household", label: t("tabs.household"), icon: "cook" },
              { to: "/lists", label: t("tabs.lists"), icon: "lists" },
              { to: "/home", label: t("tabs.home"), icon: "home" },
            ]}
          />
          {asking && (
            <Assistant
              householdId={session.household.id}
              onClose={(changed) => {
                setAsking(false);
                if (changed) setGeneration((g) => g + 1);
              }}
            />
          )}
          <CallView />
        </div>
      </CallProvider>
    </AssistantContext.Provider>
  );
}
