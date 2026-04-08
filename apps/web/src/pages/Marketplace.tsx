import { useState, useEffect } from "react";
import { ShoppingBag, Download, Star, Search } from "lucide-react";
import { api } from "../lib/api";
import { useNavigate } from "react-router-dom";

interface Template {
  id: string; title: string; description: string; genre: string;
  price: number; currency: string; downloads: number;
  rating?: number; ratingCount: number; previewImages: string[]; tags: string[];
}

const GENRES = ["all", "platformer", "runner", "puzzle", "top-down", "card", "trivia"];

export function Marketplace() {
  const [templates, setTemplates]   = useState<Template[]>([]);
  const [genre,     setGenre]       = useState("all");
  const [search,    setSearch]      = useState("");
  const [sort,      setSort]        = useState("downloads");
  const [loading,   setLoading]     = useState(true);
  const [cloning,   setCloning]     = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => { load(); }, [genre, sort]);

  async function load() {
    setLoading(true);
    try {
      const params = new URLSearchParams({ sort, ...(genre !== "all" ? { genre } : {}) });
      const r = await api.get(`/marketplace?${params}`);
      setTemplates(r.data.templates);
    } finally { setLoading(false); }
  }

  async function cloneTemplate(id: string) {
    setCloning(id);
    try {
      const r = await api.post(`/marketplace/${id}/purchase`);
      if (r.data.requiresPayment) {
        alert("Paid templates coming soon. Check back!");
      } else {
        navigate(`/studio/${r.data.newProjectId}`);
      }
    } catch { alert("Could not clone template."); }
    finally { setCloning(null); }
  }

  const visible = templates.filter(t =>
    !search || t.title.toLowerCase().includes(search.toLowerCase()) || t.tags.some(tag => tag.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      {/* Header */}
      <div className="border-b border-gray-800 bg-gray-900 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <ShoppingBag className="w-5 h-5 text-violet-400" />
            <h1 className="text-lg font-bold">Template Marketplace</h1>
          </div>
          <button onClick={() => navigate("/dashboard")} className="text-sm text-gray-400 hover:text-gray-200">← Dashboard</button>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-6">
        {/* Filters */}
        <div className="flex flex-wrap gap-3 mb-6">
          <div className="relative flex-1 min-w-48">
            <Search className="absolute left-2.5 top-2.5 w-4 h-4 text-gray-500" />
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search templates…"
              className="w-full pl-8 pr-3 py-2 text-sm bg-gray-800 border border-gray-700 rounded-lg text-gray-200 placeholder-gray-500" />
          </div>
          <select value={genre} onChange={e => setGenre(e.target.value)}
            className="text-sm bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-gray-200">
            {GENRES.map(g => <option key={g} value={g}>{g === "all" ? "All Genres" : g}</option>)}
          </select>
          <select value={sort} onChange={e => setSort(e.target.value)}
            className="text-sm bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-gray-200">
            <option value="downloads">Most Downloaded</option>
            <option value="newest">Newest</option>
            <option value="price">Lowest Price</option>
          </select>
        </div>

        {loading && <div className="text-center text-gray-500 py-16">Loading templates…</div>}

        {!loading && visible.length === 0 && (
          <div className="text-center py-16">
            <ShoppingBag className="w-12 h-12 text-gray-700 mx-auto mb-3" />
            <p className="text-gray-500">No templates yet.{search ? " Try a different search." : " Check back soon!"}</p>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visible.map(t => (
            <div key={t.id} className="bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden hover:border-violet-700 transition-colors">
              {/* Preview image */}
              <div className="h-36 bg-gradient-to-br from-violet-900/30 to-gray-800 flex items-center justify-center">
                {t.previewImages[0]
                  ? <img src={t.previewImages[0]} alt={t.title} className="w-full h-full object-cover" />
                  : <ShoppingBag className="w-10 h-10 text-gray-700" />
                }
              </div>
              <div className="p-4">
                <div className="flex items-start justify-between gap-2 mb-1">
                  <h3 className="font-semibold text-gray-100 text-sm leading-snug">{t.title}</h3>
                  <span className="text-xs font-bold text-violet-400 flex-shrink-0">{t.price === 0 ? "Free" : `$${t.price}`}</span>
                </div>
                <p className="text-xs text-gray-500 mb-2 line-clamp-2">{t.description}</p>
                <div className="flex items-center gap-3 mb-3 text-xs text-gray-600">
                  <span className="capitalize">{t.genre}</span>
                  <span className="flex items-center gap-0.5"><Download className="w-3 h-3" />{t.downloads}</span>
                  {t.rating && <span className="flex items-center gap-0.5"><Star className="w-3 h-3 text-yellow-500" />{t.rating.toFixed(1)}</span>}
                </div>
                <button onClick={() => cloneTemplate(t.id)} disabled={cloning === t.id}
                  className="w-full py-1.5 text-xs font-semibold bg-violet-600 hover:bg-violet-500 rounded-lg text-white transition-colors disabled:opacity-50">
                  {cloning === t.id ? "Cloning…" : t.price === 0 ? "Use Template" : `Buy — $${t.price}`}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
