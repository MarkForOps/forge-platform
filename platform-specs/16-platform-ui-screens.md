# AGENT SPEC: Platform UI — All Screens
**Agent Name:** platform-screens-agent
**Reads:** This file + 08-platform-ui.md (already built Studio screen)
**Writes:** All remaining screens in `apps/web/src/pages/` and `apps/web/src/components/`
**Depends On:** 08-platform-ui.md complete, 09-backend-api.md complete

---

## Screens To Build

08-platform-ui.md built: Studio.tsx, Dashboard.tsx (partial).
This spec builds everything else the platform needs.

---

## Screen 1: Landing Page

Write `apps/web/src/pages/Landing.tsx`:

```tsx
export function Landing() {
  return (
    <div className="min-h-screen bg-gray-950 text-white">
      {/* Nav */}
      <nav className="flex items-center justify-between px-8 py-5 border-b border-gray-800">
        <div className="font-bold text-xl text-orange-500">FORGE</div>
        <div className="flex gap-4">
          <Link to="/signin" className="text-gray-400 hover:text-white text-sm">Sign in</Link>
          <Link to="/signup" className="bg-orange-500 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-orange-400">
            Start free
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <div className="max-w-4xl mx-auto px-8 pt-24 pb-16 text-center">
        <h1 className="text-5xl font-bold mb-6 leading-tight">
          Make a real game.<br/>No coding. No team.
        </h1>
        <p className="text-xl text-gray-400 mb-10 max-w-2xl mx-auto">
          Describe your game. Upload your art. FORGE builds, tests, and publishes it — 
          from idea to Android in under an hour.
        </p>
        <Link to="/signup" className="inline-block bg-orange-500 hover:bg-orange-400 text-white px-8 py-4 rounded-xl text-lg font-bold">
          Build my first game — it's free →
        </Link>
      </div>

      {/* How it works — 3 steps */}
      <div className="max-w-5xl mx-auto px-8 py-16">
        <h2 className="text-2xl font-bold text-center mb-12">How it works</h2>
        <div className="grid grid-cols-3 gap-8">
          {[
            { n: "1", title: "Describe your game", body: "Tell FORGE what kind of game you want. Genre, theme, feel — anything. The AI writes the game design." },
            { n: "2", title: "Upload your art", body: "Drop in your character sprite or any image. FORGE removes backgrounds, slices sprite sheets, and wires up animations." },
            { n: "3", title: "Hit publish", body: "Get an Android APK to install on your phone, a web link to share with friends, and a path to the Play Store." },
          ].map(step => (
            <div key={step.n} className="bg-gray-900 rounded-2xl p-6 border border-gray-800">
              <div className="w-10 h-10 bg-orange-500 rounded-full flex items-center justify-center font-bold text-lg mb-4">{step.n}</div>
              <h3 className="font-semibold text-lg mb-2">{step.title}</h3>
              <p className="text-gray-400 text-sm leading-relaxed">{step.body}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Pricing preview */}
      <div className="max-w-4xl mx-auto px-8 py-16 text-center border-t border-gray-800">
        <h2 className="text-2xl font-bold mb-4">Simple pricing</h2>
        <p className="text-gray-400 mb-8">Start free. Upgrade when you're ready to publish.</p>
        <div className="grid grid-cols-3 gap-6">
          {[
            { name: "Free", price: "$0", features: ["1 game", "Web play link", "25 AI credits/month"], cta: "Start free" },
            { name: "Creator", price: "$19/mo", features: ["Unlimited games", "Android APK", "500 credits/month", "15% rev share"], cta: "Start creating", highlight: true },
            { name: "Pro", price: "$79/mo", features: ["Everything in Creator", "Your own developer account", "No revenue share", "Priority builds"], cta: "Go Pro" },
          ].map(plan => (
            <div key={plan.name} className={`rounded-2xl p-6 border ${plan.highlight ? "border-orange-500 bg-orange-950" : "border-gray-800 bg-gray-900"}`}>
              <div className="font-bold text-lg mb-1">{plan.name}</div>
              <div className="text-3xl font-bold mb-4">{plan.price}</div>
              <ul className="text-sm text-gray-400 space-y-2 mb-6">
                {plan.features.map(f => <li key={f}>✓ {f}</li>)}
              </ul>
              <Link to="/signup" className={`block text-center py-3 rounded-xl font-semibold text-sm ${plan.highlight ? "bg-orange-500 text-white" : "border border-gray-700 text-gray-300"}`}>
                {plan.cta}
              </Link>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
```

---

## Screen 2: Auth (Sign Up / Sign In)

Write `apps/web/src/pages/Auth.tsx`:

```tsx
export function Auth({ mode }: { mode: "signup" | "signin" }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError("");
    try {
      if (mode === "signup") {
        await api.signUp(email, password);
      } else {
        await api.signIn(email, password);
      }
      navigate("/dashboard");
    } catch (err: any) {
      setError(err.response?.data?.error ?? "Something went wrong");
    } finally { setLoading(false); }
  }

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="text-orange-500 font-bold text-2xl mb-2">FORGE</div>
          <h1 className="text-xl font-semibold">{mode === "signup" ? "Create your account" : "Welcome back"}</h1>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-sm text-gray-400 block mb-1">Email</label>
            <input
              type="email" value={email} onChange={e => setEmail(e.target.value)} required
              className="w-full bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 text-white outline-none focus:border-orange-500"
              placeholder="you@example.com"
            />
          </div>
          <div>
            <label className="text-sm text-gray-400 block mb-1">Password</label>
            <input
              type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8}
              className="w-full bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 text-white outline-none focus:border-orange-500"
              placeholder="8+ characters"
            />
          </div>

          {error && <p className="text-red-400 text-sm">{error}</p>}

          <button type="submit" disabled={loading}
            className="w-full bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-white py-3 rounded-xl font-semibold">
            {loading ? "..." : mode === "signup" ? "Create account" : "Sign in"}
          </button>
        </form>

        <p className="text-center text-sm text-gray-500 mt-6">
          {mode === "signup"
            ? <span>Already have an account? <Link to="/signin" className="text-orange-400">Sign in</Link></span>
            : <span>No account? <Link to="/signup" className="text-orange-400">Sign up free</Link></span>
          }
        </p>
      </div>
    </div>
  );
}
```

---

## Screen 3: Onboarding Wizard (New Game Flow)

Write `apps/web/src/pages/NewGame.tsx`:

```tsx
type Step = "genre" | "describe" | "art" | "platform";

const GENRES = [
  { id: "platformer", label: "Platformer", icon: "🏃", desc: "Run, jump, collect" },
  { id: "runner",     label: "Runner",     icon: "⚡", desc: "Dodge and dash" },
  { id: "match-3",   label: "Match-3",    icon: "🔮", desc: "Match and clear" },
  { id: "idle",      label: "Idle",       icon: "🌱", desc: "Grow and build" },
  { id: "puzzle",    label: "Puzzle",     icon: "🧩", desc: "Think and solve" },
  { id: "arcade",    label: "Arcade",     icon: "🕹️", desc: "Score and survive" },
];

export function NewGame() {
  const [step, setStep] = useState<Step>("genre");
  const [genre, setGenre] = useState("");
  const [description, setDescription] = useState("");
  const [artFile, setArtFile] = useState<File | null>(null);
  const [platforms, setPlatforms] = useState(["android", "web"]);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function handleCreate() {
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("genre", genre);
      formData.append("description", description);
      formData.append("platforms", JSON.stringify(platforms));
      if (artFile) formData.append("characterArt", artFile);
      const { data } = await api.post("/projects", formData);
      navigate(`/studio/${data.project.id}`);
    } finally { setLoading(false); }
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white flex items-center justify-center p-6">
      <div className="w-full max-w-2xl">

        {/* Progress indicator */}
        <div className="flex gap-2 mb-8 justify-center">
          {(["genre","describe","art","platform"] as Step[]).map((s, i) => (
            <div key={s} className={`w-2 h-2 rounded-full ${step === s ? "bg-orange-500" : i < ["genre","describe","art","platform"].indexOf(step) ? "bg-orange-800" : "bg-gray-700"}`} />
          ))}
        </div>

        {/* Genre step */}
        {step === "genre" && (
          <div>
            <h2 className="text-2xl font-bold mb-2 text-center">What kind of game?</h2>
            <p className="text-gray-400 text-center mb-8">Pick the genre that fits your idea</p>
            <div className="grid grid-cols-3 gap-3">
              {GENRES.map(g => (
                <button key={g.id} onClick={() => { setGenre(g.id); setStep("describe"); }}
                  className={`p-4 rounded-2xl border text-left transition-all ${genre === g.id ? "border-orange-500 bg-orange-950" : "border-gray-800 bg-gray-900 hover:border-gray-700"}`}>
                  <div className="text-3xl mb-2">{g.icon}</div>
                  <div className="font-semibold">{g.label}</div>
                  <div className="text-xs text-gray-400 mt-1">{g.desc}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Describe step */}
        {step === "describe" && (
          <div>
            <h2 className="text-2xl font-bold mb-2 text-center">Describe your game</h2>
            <p className="text-gray-400 text-center mb-8">One or two sentences is enough — be specific about the fun part</p>
            <textarea
              value={description} onChange={e => setDescription(e.target.value)}
              rows={4} placeholder={`e.g. "A fox runs through a forest collecting acorns. Owls swoop down as enemies. Cozy forest art style."`}
              className="w-full bg-gray-900 border border-gray-700 rounded-xl p-4 text-white outline-none focus:border-orange-500 resize-none text-sm"
            />
            <div className="flex gap-3 mt-4">
              <button onClick={() => setStep("genre")} className="px-4 py-2 text-gray-400 text-sm">← Back</button>
              <button onClick={() => setStep("art")} disabled={description.trim().length < 10}
                className="flex-1 bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-white py-3 rounded-xl font-semibold">
                Next →
              </button>
            </div>
          </div>
        )}

        {/* Art step */}
        {step === "art" && (
          <div>
            <h2 className="text-2xl font-bold mb-2 text-center">Add your character</h2>
            <p className="text-gray-400 text-center mb-8">Optional — FORGE will use AI art if you skip this</p>
            <div
              className="border-2 border-dashed border-gray-700 rounded-2xl p-12 text-center cursor-pointer hover:border-gray-500 transition-colors"
              onClick={() => document.getElementById("art-upload")?.click()}
              onDrop={e => { e.preventDefault(); setArtFile(e.dataTransfer.files[0]); }}
              onDragOver={e => e.preventDefault()}
            >
              {artFile ? (
                <div>
                  <div className="text-4xl mb-2">✓</div>
                  <p className="text-green-400 font-semibold">{artFile.name}</p>
                  <p className="text-gray-500 text-sm mt-1">Click to change</p>
                </div>
              ) : (
                <div>
                  <div className="text-4xl mb-3">🖼️</div>
                  <p className="font-semibold mb-1">Drop your character art here</p>
                  <p className="text-gray-400 text-sm">PNG, JPG, or sprite sheet — any size</p>
                </div>
              )}
            </div>
            <input id="art-upload" type="file" accept="image/*" className="hidden" onChange={e => setArtFile(e.target.files?.[0] ?? null)} />
            <div className="flex gap-3 mt-4">
              <button onClick={() => setStep("describe")} className="px-4 py-2 text-gray-400 text-sm">← Back</button>
              <button onClick={() => setStep("platform")} className="flex-1 bg-orange-500 hover:bg-orange-400 text-white py-3 rounded-xl font-semibold">
                {artFile ? "Next →" : "Skip, use AI art →"}
              </button>
            </div>
          </div>
        )}

        {/* Platform step */}
        {step === "platform" && (
          <div>
            <h2 className="text-2xl font-bold mb-2 text-center">Where will players play?</h2>
            <p className="text-gray-400 text-center mb-8">You can add more platforms later</p>
            <div className="space-y-3">
              {[
                { id: "android", icon: "📱", label: "Android", sub: "Free to test · $25 to publish on Play Store" },
                { id: "web",     icon: "🌐", label: "Web",     sub: "Share a link instantly — no install needed" },
                { id: "ios",     icon: "🍎", label: "iOS",     sub: "$99/year · Requires Mac computer" },
              ].map(p => (
                <div key={p.id}
                  onClick={() => setPlatforms(prev => prev.includes(p.id) ? prev.filter(x => x !== p.id) : [...prev, p.id])}
                  className={`flex items-center gap-4 p-4 rounded-xl border cursor-pointer transition-all ${platforms.includes(p.id) ? "border-orange-500 bg-orange-950" : "border-gray-800 bg-gray-900 hover:border-gray-700"}`}>
                  <span className="text-2xl">{p.icon}</span>
                  <div className="flex-1">
                    <div className="font-semibold">{p.label}</div>
                    <div className="text-xs text-gray-400">{p.sub}</div>
                  </div>
                  <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center text-xs ${platforms.includes(p.id) ? "bg-orange-500 border-orange-500 text-white" : "border-gray-600"}`}>
                    {platforms.includes(p.id) && "✓"}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setStep("art")} className="px-4 py-2 text-gray-400 text-sm">← Back</button>
              <button onClick={handleCreate} disabled={loading || platforms.length === 0}
                className="flex-1 bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-white py-4 rounded-xl font-bold text-lg">
                {loading ? "Building..." : "Build my game →"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
```

---

## Screen 4: Game Ready (Share Screen)

Write `apps/web/src/pages/GameReady.tsx`:

```tsx
export function GameReady() {
  const { projectId } = useParams();
  const [project, setProject] = useState<Project | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => { api.getProject(projectId!).then(r => setProject(r.data.project)); }, [projectId]);

  const webLink = `https://play.yourplatform.com/${projectId}`;

  function copyLink() {
    navigator.clipboard.writeText(webLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (!project) return <div className="min-h-screen bg-gray-950 flex items-center justify-center"><div className="text-gray-500">Loading...</div></div>;

  return (
    <div className="min-h-screen bg-gray-950 text-white flex items-center justify-center p-6">
      <div className="max-w-lg w-full text-center">
        <div className="text-6xl mb-4">🎮</div>
        <h1 className="text-3xl font-bold mb-2">{project.title}</h1>
        <p className="text-gray-400 mb-8">Your game is ready to play!</p>

        <div className="space-y-4">
          {project.platforms?.includes("web") && (
            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 text-left">
              <div className="flex items-center gap-3 mb-3">
                <span className="text-2xl">🌐</span>
                <div>
                  <p className="font-semibold">Play in browser</p>
                  <p className="text-xs text-gray-400">Share with anyone — no install needed</p>
                </div>
              </div>
              <div className="flex gap-2">
                <code className="flex-1 bg-gray-800 rounded-lg px-3 py-2 text-sm text-orange-300 overflow-hidden text-ellipsis whitespace-nowrap">{webLink}</code>
                <button onClick={copyLink} className="px-3 py-2 bg-orange-500 text-white rounded-lg text-sm font-semibold">
                  {copied ? "Copied!" : "Copy"}
                </button>
              </div>
            </div>
          )}

          {project.platforms?.includes("android") && (
            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 text-left">
              <div className="flex items-center gap-3 mb-3">
                <span className="text-2xl">📱</span>
                <div>
                  <p className="font-semibold">Install on your phone</p>
                  <p className="text-xs text-gray-400">Download the APK and install directly</p>
                </div>
              </div>
              <a href={`/api/projects/${projectId}/download/apk`}
                className="block text-center py-3 bg-green-700 hover:bg-green-600 text-white rounded-xl font-semibold text-sm">
                📥 Download APK
              </a>
              <p className="text-xs text-gray-500 mt-2 text-center">
                <a href="/help/install-apk" className="underline">How to install on Android</a>
              </p>
            </div>
          )}

          <div className="flex gap-3">
            <Link to={`/studio/${projectId}`} className="flex-1 py-3 border border-gray-700 text-gray-300 rounded-xl text-sm font-semibold text-center hover:border-gray-600">
              ← Back to editor
            </Link>
            <Link to={`/studio/${projectId}/publish`} className="flex-1 py-3 bg-orange-500 text-white rounded-xl text-sm font-semibold text-center hover:bg-orange-400">
              Publish to Play Store →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
```

---

## Screen 5: Settings + Billing

Write `apps/web/src/pages/Settings.tsx` with these sections:
- **Account:** email, change password
- **Plan:** current plan badge, upgrade/downgrade buttons → Stripe Billing Portal
- **Developer accounts:** connect Apple Developer / Google Play Console
- **Danger zone:** delete account

---

## App Router

Update `apps/web/src/App.tsx`:

```tsx
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Landing }    from "./pages/Landing";
import { Auth }       from "./pages/Auth";
import { Dashboard }  from "./pages/Dashboard";
import { NewGame }    from "./pages/NewGame";
import { Studio }     from "./pages/Studio";
import { GameReady }  from "./pages/GameReady";
import { Settings }   from "./pages/Settings";
import { useAuth }    from "./hooks/useAuth";

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  return user ? <>{children}</> : <Navigate to="/signin" />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/"             element={<Landing />} />
        <Route path="/signup"       element={<Auth mode="signup" />} />
        <Route path="/signin"       element={<Auth mode="signin" />} />
        <Route path="/dashboard"    element={<PrivateRoute><Dashboard /></PrivateRoute>} />
        <Route path="/new"          element={<PrivateRoute><NewGame /></PrivateRoute>} />
        <Route path="/studio/:id"   element={<PrivateRoute><Studio /></PrivateRoute>} />
        <Route path="/ready/:projectId" element={<PrivateRoute><GameReady /></PrivateRoute>} />
        <Route path="/settings"     element={<PrivateRoute><Settings /></PrivateRoute>} />
        <Route path="*"             element={<Navigate to="/" />} />
      </Routes>
    </BrowserRouter>
  );
}
```

---

## Completion Status

Write `apps/web/platform-screens-agent-complete.json`:
```json
{
  "agent": "platform-screens-agent",
  "status": "complete",
  "screensBuilt": ["Landing", "Auth", "NewGame", "GameReady", "Settings"],
  "routerUpdated": true
}
```
