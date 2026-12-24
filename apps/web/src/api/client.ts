import createClient from "openapi-fetch";
import { send } from "../outbox";
import type { components, paths } from "./schema.gen";

// Same origin: Caddy (production) or the Vite proxy (development) forwards API paths, so the
// HttpOnly session cookie travels with every call and no token ever reaches this code.
export const api = createClient<paths>({
  baseUrl: window.location.origin,
  credentials: "same-origin",
  // Looked up per call rather than captured once, so tests can stub fetch. What the app needs to
  // open is kept on the device and answers when the network doesn't (cache.ts); changes made
  // offline wait and go out once it's back (outbox.ts).
  fetch: (req) => send(req, (r) => globalThis.fetch(r)),
});

export type PushTopic = components["schemas"]["PushTopic"];
export type User = components["schemas"]["User"];
export type Household = components["schemas"]["Household"];
export type HouseholdDetail = components["schemas"]["HouseholdDetail"];
export type Question = components["schemas"]["Question"];
export type Member = components["schemas"]["Member"];
export type Suggestions = components["schemas"]["Suggestions"];
export type Recipe = components["schemas"]["Recipe"];
export type PlannedMeal = components["schemas"]["PlannedMeal"];
export type Rating = components["schemas"]["Rating"];
export type MealRating = components["schemas"]["MealRating"];
export type MealRecap = components["schemas"]["MealRecap"];
export type MealRef = components["schemas"]["MealRef"];
export type MealIdea = components["schemas"]["MealIdea"];
export type Home = components["schemas"]["Home"];
export type Light = components["schemas"]["Light"];
export type Scene = components["schemas"]["Scene"];
export type Reading = components["schemas"]["Reading"];
export type Room = components["schemas"]["Room"];
export type WatchShelf = components["schemas"]["WatchShelf"];
export type WatchLibrary = components["schemas"]["WatchLibrary"];
export type WatchTitle = components["schemas"]["WatchTitle"];
export type WatchIdea = components["schemas"]["WatchIdea"];
export type DateNight = components["schemas"]["DateNight"];
export type DateIdea = components["schemas"]["DateIdea"];
export type TonightPick = components["schemas"]["TonightPick"];
export type Entry = components["schemas"]["Entry"];
export type Moment = components["schemas"]["Moment"];
export type MomentFields = components["schemas"]["MomentFields"];
export type MomentKind = components["schemas"]["MomentKind"];
export type MomentMonth = components["schemas"]["MomentMonth"];
export type Resurfaced = components["schemas"]["Resurfaced"];
export type YearReview = components["schemas"]["YearReview"];
export type ShoppingItem = components["schemas"]["ShoppingItem"];
export type ShoppingAisle = components["schemas"]["ShoppingAisle"];
export type Document = components["schemas"]["Document"];
export type BucketItem = components["schemas"]["BucketItem"];
export type BucketKind = components["schemas"]["BucketKind"];
export type Chore = components["schemas"]["Chore"];
export type Gifts = components["schemas"]["Gifts"];
export type GiftIdea = components["schemas"]["GiftIdea"];
export type OccasionRepeat = components["schemas"]["OccasionRepeat"];
export type Occasion = components["schemas"]["Occasion"];
export type GiftPerson = components["schemas"]["GiftPerson"];
export type ChoreFields = components["schemas"]["ChoreFields"];
export type ChoreCompletion = components["schemas"]["ChoreCompletion"];
export type ChoreFairness = components["schemas"]["ChoreFairness"];
export type Trip = components["schemas"]["Trip"];
export type TripFields = components["schemas"]["TripFields"];
export type TripOption = components["schemas"]["TripOption"];
export type TripOptionFields = components["schemas"]["TripOptionFields"];
export type PackingItem = components["schemas"]["PackingItem"];
export type Wish = components["schemas"]["Wish"];
export type WishFields = components["schemas"]["WishFields"];
export type Expense = components["schemas"]["Expense"];
export type ExpenseCategory = components["schemas"]["ExpenseCategory"];
export type ExpenseFields = components["schemas"]["ExpenseFields"];
export type ExpenseMonth = components["schemas"]["ExpenseMonth"];
export type Balance = components["schemas"]["Balance"];
export type Transfer = components["schemas"]["Transfer"];
export type EntryKind = components["schemas"]["EntryKind"];
export type EntryFields = components["schemas"]["EntryFields"];
export type Visibility = components["schemas"]["Visibility"];
export type Repeat = components["schemas"]["Repeat"];
export type Call = components["schemas"]["Call"];
export type Conversation = components["schemas"]["Conversation"];
export type ChatMessage = components["schemas"]["ChatMessage"];
export type ChatRequest = components["schemas"]["ChatRequest"];
export type McpToken = components["schemas"]["McpToken"];
export type TokenAccess = components["schemas"]["TokenAccess"];
export type VoiceSettings = components["schemas"]["VoiceSettings"];
export type ApiError = components["schemas"]["Error"];
