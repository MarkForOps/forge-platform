import { Link } from "react-router-dom";
import { Wand2, Zap, Gamepad2, TrendingUp, Star, ArrowRight, CheckCircle2 } from "lucide-react";

const FEATURES = [
  { icon: Wand2,    title: "Describe → Play",        desc: "Type a game idea in plain English. Our AI pipeline designs, codes, and ships a real browser game in minutes." },
  { icon: Zap,      title: "7-Stage AI Pipeline",    desc: "Game design, assets, engine code, QA, build, publishing plan, and monetization strategy — all automated." },
  { icon: Gamepad2, title: "4 Genre Engines",        desc: "Purpose-built engines for Endless Runner, Match-3, Platformer, and Idle/Clicker — each with real mechanics." },
  { icon: TrendingUp, title: "Track & Improve",      desc: "Dashboard shows every game you've built with live build logs and one-click play links." },
];

const STEPS = [
  { n: "1", label: "Describe",  desc: "Write a sentence or two about your game idea — genre, theme, characters." },
  { n: "2", label: "Build",     desc: "7 AI agents run in sequence: GDD → art palette → game code → QA → HTML build." },
  { n: "3", label: "Play",      desc: "A playable browser game appears. Share the link with anyone — no install needed." },
];

const PLANS = [
  { name: "Free",    price: "$0",    credits: "5 games / mo",  features: ["All genres", "Play links", "Build logs"] },
  { name: "Pro",     price: "$19",   credits: "50 games / mo", features: ["Everything in Free", "DALL-E thumbnails", "Priority queue"] },
  { name: "Studio",  price: "$79",   credits: "Unlimited",     features: ["Everything in Pro",  "API access", "Custom domain"] },
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      {/* Nav */}
      <nav className="flex items-center justify-between px-6 py-4 border-b border-gray-900 max-w-6xl mx-auto">
        <div className="flex items-center gap-2 font-bold text-lg">
          <Gamepad2 className="w-6 h-6 text-violet-400" /> Forge
        </div>
        <div className="flex items-center gap-4">
          <Link to="/signin"  className="text-sm text-gray-400 hover:text-gray-100 transition-colors">Sign In</Link>
          <Link to="/signup"  className="text-sm px-4 py-2 bg-violet-600 hover:bg-violet-500 rounded-lg font-medium transition-colors">Get Started</Link>
        </div>
      </nav>

      {/* Hero */}
      <section className="text-center py-24 px-6 max-w-4xl mx-auto">
        <div className="inline-flex items-center gap-2 text-xs font-medium bg-violet-500/10 text-violet-400 border border-violet-500/20 px-3 py-1 rounded-full mb-6">
          <Star className="w-3 h-3" /> Powered by GPT-4.1
        </div>
        <h1 className="text-5xl md:text-6xl font-extrabold leading-tight mb-6">
          Describe a game.<br />
          <span className="text-violet-400">Play it in minutes.</span>
        </h1>
        <p className="text-xl text-gray-400 mb-10 max-w-2xl mx-auto">
          Forge turns a plain-English description into a fully playable browser game using a 7-stage AI pipeline — no code required.
        </p>
        <div className="flex items-center justify-center gap-4 flex-wrap">
          <Link to="/signup"
            className="flex items-center gap-2 px-7 py-3.5 bg-violet-600 hover:bg-violet-500 rounded-xl text-base font-semibold transition-colors">
            Build Your First Game <ArrowRight className="w-4 h-4" />
          </Link>
          <Link to="/signin" className="px-7 py-3.5 border border-gray-700 hover:border-gray-500 rounded-xl text-base text-gray-300 transition-colors">
            Sign In
          </Link>
        </div>
      </section>

      {/* How it works */}
      <section className="py-16 px-6 max-w-5xl mx-auto">
        <h2 className="text-3xl font-bold text-center mb-12">How it works</h2>
        <div className="grid md:grid-cols-3 gap-6">
          {STEPS.map(s => (
            <div key={s.n} className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
              <div className="w-10 h-10 bg-violet-600/20 rounded-xl flex items-center justify-center text-violet-400 font-bold text-lg mb-4">
                {s.n}
              </div>
              <h3 className="font-semibold text-lg mb-2">{s.label}</h3>
              <p className="text-gray-400 text-sm leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="py-16 px-6 bg-gray-900/40 border-y border-gray-800">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-3xl font-bold text-center mb-12">Everything you need</h2>
          <div className="grid md:grid-cols-2 gap-6">
            {FEATURES.map(f => (
              <div key={f.title} className="flex gap-4 p-6 bg-gray-900 border border-gray-800 rounded-2xl">
                <div className="w-10 h-10 bg-violet-600/20 rounded-xl flex items-center justify-center flex-shrink-0">
                  <f.icon className="w-5 h-5 text-violet-400" />
                </div>
                <div>
                  <h3 className="font-semibold mb-1">{f.title}</h3>
                  <p className="text-sm text-gray-400 leading-relaxed">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section className="py-16 px-6 max-w-5xl mx-auto">
        <h2 className="text-3xl font-bold text-center mb-4">Simple pricing</h2>
        <p className="text-center text-gray-400 mb-12">Start free. Upgrade when you're ready.</p>
        <div className="grid md:grid-cols-3 gap-6">
          {PLANS.map((p, i) => (
            <div key={p.name} className={`rounded-2xl p-6 border ${i === 1 ? "border-violet-500 bg-violet-600/10" : "border-gray-800 bg-gray-900"}`}>
              {i === 1 && <div className="text-xs font-bold text-violet-400 mb-2 uppercase tracking-wider">Most Popular</div>}
              <h3 className="text-lg font-bold mb-1">{p.name}</h3>
              <div className="text-3xl font-extrabold mb-1">{p.price}<span className="text-base font-normal text-gray-400">/mo</span></div>
              <div className="text-sm text-gray-400 mb-6">{p.credits}</div>
              <ul className="space-y-2 mb-8">
                {p.features.map(f => (
                  <li key={f} className="flex items-center gap-2 text-sm text-gray-300">
                    <CheckCircle2 className="w-4 h-4 text-green-400 flex-shrink-0" /> {f}
                  </li>
                ))}
              </ul>
              <Link to="/signup"
                className={`block text-center py-2.5 rounded-xl font-medium text-sm transition-colors ${i === 1 ? "bg-violet-600 hover:bg-violet-500" : "bg-gray-800 hover:bg-gray-700"}`}>
                Get Started
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-gray-900 py-10 text-center text-sm text-gray-600">
        <div className="flex items-center justify-center gap-2 mb-2 text-gray-500">
          <Gamepad2 className="w-4 h-4" /> Forge Platform
        </div>
        <p className="mb-3">Built with GPT-4.1 · Phaser 3 · Neon PostgreSQL</p>
        <div className="flex items-center justify-center gap-6 text-xs text-gray-700">
          <Link to="/privacy" className="hover:text-gray-400 transition-colors">Privacy Policy</Link>
          <Link to="/terms"   className="hover:text-gray-400 transition-colors">Terms of Service</Link>
          <a href="mailto:support@forge.dev" className="hover:text-gray-400 transition-colors">Contact</a>
        </div>
      </footer>
    </div>
  );
}
