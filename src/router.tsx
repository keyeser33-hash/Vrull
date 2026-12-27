import type { ComponentType } from 'react'
import type { RouteObject } from 'react-router'
import { AppShell } from '@/components/layout/app-shell'
import { DayModeRoot } from '@/components/layout/day-mode-root'
import type { ShellHandle, TabId } from '@/components/layout/nav-places'
import { AppGate } from '@/routes/gate'
import { Moved } from '@/routes/moved'
import { CrashPage, NotFoundPage } from '@/components/layout/not-found'

/** Tab-i aktiv i një rruge te korniza; `null` pa tab-bar (cilësimet, editorët, shtimi). */
const tab = (id: TabId | null): { handle: ShellHandle } => ({ handle: { tab: id } })

/**
 * Ekrani ngarkohet kur hapet rruga (V2-E1-16a): paketa e nisjes mban kornizën, portën dhe të dhënat.
 * Skedarët janë në APK, ndaj asnjë ekran nuk pret rrjetin. Gjatë ngarkimit React Router mban ekranin e
 * mëparshëm, pa gjendje ngarkimi në mes. Në hapjen e parë korniza (kreu, tab-bar-i) vizatohet menjëherë
 * dhe vendi i ekranit mbetet bosh disa milisekonda (`hydrateFallbackElement`), pa skelet që kërcen.
 */
function screen<Module>(load: () => Promise<Module>, pick: (module: Module) => ComponentType) {
  return { lazy: async () => ({ Component: pick(await load()) }), hydrateFallbackElement: <></> }
}

const today = () => import('@/routes/today')
const program = () => import('@/routes/program')
const library = () => import('@/routes/library')
const exercise = () => import('@/routes/exercise')
const editor = () => import('@/routes/program-editor')
const history = () => import('@/routes/history')
const progress = () => import('@/routes/progress')

// Ekranet e app-it pas hyrjes (testet i përdorin pa portën). Pesë tab-et: Sot, Programi, Ushqimi,
// Progresi, Miqtë; Trupi jeton brenda Progresit që nga v2 (V2-E1-05).
const appScreens: RouteObject[] = [
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, ...screen(today, (m) => m.TodayPage), ...tab('today') },
      { path: 'sot/java', ...screen(() => import('@/routes/week-goals'), (m) => m.WeekGoalsPage), ...tab(null) },
      { path: 'programi', ...screen(program, (m) => m.ProgramPage), ...tab('programme') },
      { path: 'programi/biblioteka', ...screen(library, (m) => m.LibraryPage), ...tab('programme') },
      { path: 'programi/biblioteka/krijo', ...screen(() => import('@/routes/exercise-create'), (m) => m.CreateExercisePage), ...tab(null) },
      { path: 'programi/peshat', ...screen(() => import('@/routes/week-weights'), (m) => m.WeekWeightsPage), ...tab(null) },
      { path: 'programi/harta', ...screen(() => import('@/routes/programme-map'), (m) => m.ProgrammeMapPage), ...tab('programme') },
      { path: 'programi/faza/:blockId', ...screen(() => import('@/routes/stage-review'), (m) => m.PhaseReviewPage), ...tab('programme') },
      { path: 'programi/rezultati', ...screen(() => import('@/routes/stage-review'), (m) => m.ProgrammeResultPage), ...tab('programme') },
      { path: 'programi/:blockId/:week/:dayId', ...screen(program, (m) => m.WorkoutPage), ...tab('programme') },
      { path: 'ushtrimi/:exerciseId', ...screen(exercise, (m) => m.ExercisePage), ...tab('programme') },
      { path: 'programet', ...screen(editor, (m) => m.ProgramsPage), ...tab('programme') },
      { path: 'programet/:templateId', ...screen(() => import('@/routes/program-detail'), (m) => m.ProgramDetailPage), ...tab('programme') },
      { path: 'programet/importo', ...screen(() => import('@/routes/program-import'), (m) => m.ProgramImportPage), ...tab(null) },
      { path: 'programi/editori/:programId', ...screen(editor, (m) => m.ProgramEditorPage), ...tab(null) },
      { path: 'programi/editori/:programId/dita/:dayId', ...screen(editor, (m) => m.DayEditorPage), ...tab(null) },
      { path: 'programi/editori/:programId/sloti/:slotId', ...screen(() => import('@/routes/slot-editor'), (m) => m.SlotEditorPage), ...tab(null) },
      { path: 'ushqimi', ...screen(() => import('@/routes/nutrition'), (m) => m.NutritionPage), ...tab('food') },
      { path: 'ushqimi/nisja', ...screen(() => import('@/routes/food-setup'), (m) => m.FoodSetupPage), ...tab(null) },
      { path: 'ushqimi/mbyll', ...screen(() => import('@/routes/close-day'), (m) => m.CloseDayPage), ...tab(null) },
      { path: 'programi/shenoje', ...screen(() => import('@/routes/workout-after'), (m) => m.WorkoutAfterPage), ...tab(null) },
      { path: 'shtrirja', ...screen(() => import('@/routes/stretching'), (m) => m.StretchingPage), ...tab(null) },
      { path: 'ngrohja', ...screen(() => import('@/routes/warmup-flow'), (m) => m.WarmupFlowPage), ...tab(null) },
      { path: 'kardio/intervale', ...screen(() => import('@/routes/intervals'), (m) => m.IntervalsPage), ...tab(null) },
      { path: 'ushqimi/shto/:meal', ...screen(() => import('@/routes/add-food'), (m) => m.AddFoodPage), ...tab(null) },
      { path: 'ushqimi/gatimi/:dishId', ...screen(() => import('@/routes/dish'), (m) => m.DishPage), ...tab(null) },
      { path: 'ushqimi/plotesomakrot', ...screen(() => import('@/routes/fill-macros'), (m) => m.FillMacrosPage), ...tab(null) },
      { path: 'ushqimi/objektivat', ...screen(() => import('@/routes/nutrition-targets'), (m) => m.TargetsPage), ...tab(null) },
      { path: 'ushqimi/oraret', ...screen(() => import('@/routes/meal-times'), (m) => m.MealTimesPage), ...tab(null) },
      { path: 'ushqimi/blerjet', ...screen(() => import('@/routes/shopping-list'), (m) => m.ShoppingListPage), ...tab(null) },
      { path: 'ushqimi/plani', ...screen(() => import('@/routes/my-plan'), (m) => m.MyPlanPage), ...tab(null) },
      { path: 'ushqimi/suplementi', ...screen(() => import('@/routes/supplement-editor'), (m) => m.SupplementEditorPage), ...tab(null) },
      { path: 'ushqimi/suplementi/:id', ...screen(() => import('@/routes/supplement-editor'), (m) => m.SupplementEditorPage), ...tab(null) },
      { path: 'progresi', ...screen(progress, (m) => m.ProgressPage), ...tab('progress') },
      { path: 'progresi/matja', ...screen(() => import('@/routes/body-measure'), (m) => m.MeasurePage), ...tab(null) },
      { path: 'progresi/fotot', ...screen(() => import('@/routes/photos'), (m) => m.PhotosPage), ...tab('progress') },
      { path: 'progresi/fotot/krahaso', ...screen(() => import('@/routes/photos-compare'), (m) => m.PhotosComparePage), ...tab(null) },
      { path: 'progresi/muaji/:month', ...screen(() => import('@/routes/progress-month'), (m) => m.MonthPage), ...tab(null) },
      { path: 'progresi/zakonet', ...screen(() => import('@/routes/progress-habits'), (m) => m.HabitsPage), ...tab('progress') },
      { path: 'progresi/trupi', ...screen(() => import('@/routes/body'), (m) => m.BodyPage), ...tab('progress') },
      { path: 'progresi/trupi/shtresat', ...screen(() => import('@/routes/body-layers'), (m) => m.BodyLayersPage), ...tab('progress') },
      { path: 'progresi/trupi/matjet', ...screen(() => import('@/routes/body-shape'), (m) => m.BodyShapePage), ...tab('progress') },
      { path: 'progresi/trupi/koha', ...screen(() => import('@/routes/body-time'), (m) => m.BodyTimePage), ...tab('progress') },
      { path: 'progresi/historiku', ...screen(history, (m) => m.HistoryPage), ...tab('progress') },
      { path: 'progresi/historiku/:sessionId', ...screen(history, (m) => m.PastSessionPage), ...tab('progress') },
      { path: 'progresi/viti/:year', ...screen(() => import('@/routes/year-review'), (m) => m.YearReviewPage), ...tab(null) },
      { path: 'progresi/rekordet', ...screen(() => import('@/routes/records'), (m) => m.RecordsPage), ...tab('progress') },
      { path: 'progresi/rekordet/:exerciseId/karta', ...screen(() => import('@/routes/record-share'), (m) => m.RecordSharePage), ...tab(null) },
      { path: 'progresi/arritjet', ...screen(() => import('@/routes/achievements'), (m) => m.AchievementsPage), ...tab('progress') },
      { path: 'progresi/meso', ...screen(() => import('@/routes/learn'), (m) => m.LearnPage), ...tab('progress') },
      // Përmbledhja e javës dhe karta për ndarje (V43, SPEC §0.3c): pa tab-bar, me "Ndaj javën" poshtë.
      { path: 'progresi/java/:monday', ...screen(() => import('@/routes/week-summary'), (m) => m.WeekSummaryPage), ...tab(null) },
      { path: 'progresi/java/:monday/karta', ...screen(() => import('@/routes/week-share'), (m) => m.WeekSharePage), ...tab(null) },
      // Ushtrimi i hapur nga Forca dhe Rekordet (V219): e njëjta faqe, me Progresin si tab dhe rekordet të parat.
      { path: 'progresi/ushtrimi/:exerciseId', ...screen(exercise, (m) => m.ExercisePage), ...tab('progress') },
      { path: 'progresi/:metric', ...screen(progress, (m) => m.MetricPage), ...tab('progress') },
      { path: 'trupi', element: <Moved to="/progresi/trupi" />, ...tab('progress') },
      { path: 'miqte', ...screen(() => import('@/routes/friends'), (m) => m.FriendsPage), ...tab('friends') },
      { path: 'miqte/fto', ...screen(() => import('@/routes/friend-invite'), (m) => m.FriendInvitePage), ...tab(null) },
      { path: 'miqte/sfida', ...screen(() => import('@/routes/friend-challenges'), (m) => m.FriendChallengesPage), ...tab(null) },
      { path: 'miqte/:friendId', ...screen(() => import('@/routes/friend-profile'), (m) => m.FriendProfilePage), ...tab(null) },
      { path: 'cilesimet', ...screen(() => import('@/routes/settings'), (m) => m.SettingsPage), ...tab(null) },
      { path: 'cilesimet/pamja', ...screen(() => import('@/routes/settings-appearance'), (m) => m.AppearancePage), ...tab(null) },
      { path: 'cilesimet/rikujtuesit', ...screen(() => import('@/routes/settings-reminders'), (m) => m.RemindersPage), ...tab(null) },
      { path: 'cilesimet/admin', ...screen(() => import('@/routes/admin-ai'), (m) => m.AdminAiPage), ...tab(null) },
      { path: 'cilesimet/ai', ...screen(() => import('@/routes/settings-ai'), (m) => m.AiSettingsPage), ...tab(null) },
      { path: 'cilesimet/profili', ...screen(() => import('@/routes/settings-profile'), (m) => m.ProfilePage), ...tab(null) },
      { path: 'cilesimet/llogaria', ...screen(() => import('@/routes/settings-account'), (m) => m.AccountPage), ...tab(null) },
      { path: 'cilesimet/pajisjet', ...screen(() => import('@/routes/settings-gym'), (m) => m.GymPage), ...tab(null) },
      { path: 'cilesimet/importo', ...screen(() => import('@/routes/workout-import'), (m) => m.WorkoutImportPage), ...tab(null) },
      { path: 'cilesimet/ndihme', ...screen(() => import('@/routes/settings-help'), (m) => m.HelpPage), ...tab(null) },
      { path: 'cilesimet/privatesia', ...screen(() => import('@/routes/settings-privacy'), (m) => m.PrivacyPage), ...tab(null) },
      { path: 'cilesimet/health-connect', ...screen(() => import('@/routes/settings-health'), (m) => m.HealthConnectPage), ...tab(null) },
      { path: 'cilesimet/ora', ...screen(() => import('@/routes/settings-watch'), (m) => m.WatchPage), ...tab(null) },
      { path: 'cilesimet/uji', ...screen(() => import('@/routes/settings-water'), (m) => m.WaterSettingsPage), ...tab(null) },
      { path: 'cilesimet/cikli', ...screen(() => import('@/routes/settings-cycle'), (m) => m.CyclePage), ...tab(null) },
      { path: 'cilesimet/admin/sugjerimet', ...screen(() => import('@/routes/admin-feedback'), (m) => m.AdminFeedbackPage), ...tab(null) },
      { path: 'cilesimet/admin/ushqimet', ...screen(() => import('@/routes/admin-foods'), (m) => m.AdminFoodsPage), ...tab(null) },
      { path: 'cilesimet/admin/ushqimet/:id', ...screen(() => import('@/routes/admin-food'), (m) => m.AdminFoodPage), ...tab(null) },
      { path: 'cilesimet/muzika', ...screen(() => import('@/routes/settings-music'), (m) => m.MusicLibraryPage), ...tab(null) },
      // Adresë e panjohur: gjendje bosh brenda kornizës, jo faqja e gabimit të React Router.
      { path: '*', element: <NotFoundPage />, ...tab(null) },
    ],
  },
  // Kutia e AI-së, seanca e stërvitjes dhe mbyllja e saj zënë gjithë ekranin, pa navigimin poshtë.
  { path: '/kutia', ...screen(() => import('@/routes/ai-box'), (m) => m.AiBoxPage) },
  { path: '/seanca', ...screen(() => import('@/routes/session'), (m) => m.SessionPage) },
  { path: '/seanca/mbyllja/:sessionId', ...screen(() => import('@/routes/session-summary'), (m) => m.SessionSummaryPage) },
]

// Pamja e ditës (`data-day`, V50) vendoset mbi të gjitha rrugët e mësipërme, edhe ato jashtë kornizës.
export const appRoutes: RouteObject[] = [{ element: <DayModeRoot />, errorElement: <CrashPage />, children: appScreens }]

// E gjithë app-i: porta vendos nëse shfaqet hyrja, hapat e para apo ekranet e mësipërme.
export const routes: RouteObject[] = [
  {
    element: <AppGate />,
    errorElement: <CrashPage />,
    children: [
      { path: '/hyrja', ...screen(() => import('@/routes/login'), (m) => m.LoginPage) },
      {
        path: '/fillimi',
        ...screen(() => import('@/routes/onboarding'), (m) => m.OnboardingPage),
        // "Ndërto timin" (V2-E1-10) dhe "Importo nga PDF" (V2-E1-11): ndërtuesi brenda hapave të parë, para profilit.
        children: [
          { path: 'importo', ...screen(() => import('@/routes/program-import'), (m) => m.ProgramImportPage) },
          { path: 'programi', ...screen(editor, (m) => m.BuildStartPage) },
          { path: 'programi/:programId', ...screen(editor, (m) => m.ProgramEditorPage) },
          { path: 'programi/:programId/dita/:dayId', ...screen(editor, (m) => m.DayEditorPage) },
          { path: 'programi/:programId/sloti/:slotId', ...screen(() => import('@/routes/slot-editor'), (m) => m.SlotEditorPage) },
        ],
      },
      ...appRoutes,
    ],
  },
  // Faqja e brendshme e sistemit Vrull: pa lidhje nga app-i, jashtë portës (pa të dhëna).
  { path: '/dev/ds', errorElement: <CrashPage />, ...screen(() => import('@/routes/dev-ds'), (m) => m.DesignSystemPage) },
]
