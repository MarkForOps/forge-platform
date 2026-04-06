import { useEffect, useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Gamepad2, Share2, Check, ExternalLink, Trophy, Loader2, ArrowLeft, Code2, QrCode } from "lucide-react";
import QRCode from "qrcode";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:3000";

interface GameMeta {
  id: string;
  title: string;
  description: string;
  status: string;
  createdAt: string;
  ogImageUrl?: string;
  topScores: { playerName: string; score: number }[];
}

export function PlayPage() {
  const { id } = useParams<{ id: string }>();
  const [meta, setMeta]         = useState<GameMeta | null>(null);
  const [error, setError]       = useState("");
  const [copied, setCopied]     = useState(false);
  const [embedCopied, setEmbedCopied] = useState(false);
  const [loading, setLoading]   = useState(true);
  const [showEmbed, setShowEmbed] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const gameUrl  = `${API_BASE}/games/${id}`;
  const shareUrl = window.location.href;
  const embedCode = `<iframe src="${gameUrl}" width="480" height="800" frameborder="0" allow="autoplay" title="${meta?.title ?? 'Play'}"></iframe>`;

  useEffect(() => {
    fetch(`${API_BASE}/games/${id}/meta`)
      .then(r => { if (!r.ok) throw new Error("Not found"); return r.json(); })
      .then(d => { setMeta(d); setLoading(false); })
      .catch(() => { setError("This game doesn't exist or isn't ready yet."); setLoading(false); });
  }, [id]);

  // Generate QR code for the share URL
  useEffect(() => {
    QRCode.toDataURL(shareUrl, { width: 160, margin: 1, color: { dark: "#a78bfa", light: "#111827" } })
      .then(url => setQrDataUrl(url))
      .catch(() => {});
  }, [shareUrl]);

  const copyLink = () => {
    navigator.clipboard.writeText(shareUrl).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  };
  const copyEmbed = () => {
    navigator.clipboard.writeText(embedCode).then(() => { setEmbedCopied(true); setTimeout(() => setEmbedCopied(false), 2000); });
  };

  if (loading) return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center">
      <Loader2 className="w-8 h-8 text-violet-400 animate-spin" />
    </div>
  );

  if (error) return (
    <div className="min-h-screen bg-gray-950 flex flex-col items-center justify-center gap-4 text-center px-4">
      <Gamepad2 className="w-12 h-12 text-gray-700" />
      <h1 className="text-xl font-semibold text-gray-300">{error}</h1>
      <Link to="/" className="text-sm text-violet-400 hover:text-violet-300">← Back to Forge</Link>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 flex flex-col">
      {/* Top bar */}
      <header className="flex items-center justify-between px-4 py-3 border-b border-gray-800 bg-gray-900/80 backdrop-blur-sm flex-shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Link to="/" className="text-gray-500 hover:text-gray-300 transition-colors flex-shrink-0">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="flex items-center gap-2 min-w-0">
            <Gamepad2 className="w-4 h-4 text-violet-400 flex-shrink-0" />
            <span className="font-semibold text-sm truncate">{meta?.title}</span>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={copyLink}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs rounded-lg transition-colors"
          >
            {copied ? <Check className="w-3 h-3 text-green-400" /> : <Share2 className="w-3 h-3" />}
            {copied ? "Copied!" : "Share"}
          </button>
          <a
            href={gameUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold rounded-lg transition-colors"
          >
            <ExternalLink className="w-3 h-3" /> Full Screen
          </a>
        </div>
      </header>

      {/* Main layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* Game iframe */}
        <div className="flex-1 bg-black flex items-center justify-center">
          <iframe
            src={gameUrl}
            title={meta?.title}
            className="w-full h-full border-0"
            style={{ maxWidth: "480px", maxHeight: "800px", margin: "auto" }}
            allow="autoplay"
          />
        </div>

        {/* Side panel */}
        <aside className="hidden lg:flex flex-col w-72 border-l border-gray-800 bg-gray-900 p-5 gap-6 overflow-y-auto flex-shrink-0">
          {/* Thumbnail */}
          {meta?.ogImageUrl && (
            <div className="rounded-xl overflow-hidden border border-gray-800 bg-gray-950">
              <img
                src={meta.ogImageUrl}
                alt={meta.title}
                className="w-full object-cover"
                style={{ maxHeight: "140px" }}
                onError={e => { (e.target as HTMLImageElement).style.display = "none"; }}
              />
            </div>
          )}
          {/* About */}
          <div>
            <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">About</h2>
            <p className="text-sm text-gray-300 leading-relaxed">{meta?.description}</p>
            <p className="text-xs text-gray-600 mt-3">
              Built {meta?.createdAt ? new Date(meta.createdAt).toLocaleDateString() : ""}
            </p>
          </div>

          {/* Top scores */}
          {meta?.topScores && meta.topScores.length > 0 && (
            <div>
              <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-amber-400" /> Top Scores
              </h2>
              <div className="space-y-1.5">
                {meta.topScores.map((s, i) => (
                  <div key={i} className="flex items-center justify-between bg-gray-800 rounded-lg px-3 py-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-gray-600 w-4 font-bold">{i + 1}</span>
                      <span className="text-sm text-gray-200 truncate max-w-[130px]">{s.playerName}</span>
                    </div>
                    <span className="text-sm font-bold text-violet-400">{s.score.toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Share / QR / Embed */}
          <div>
            <div className="flex items-center gap-3 mb-3">
              {qrDataUrl && (
                <img src={qrDataUrl} alt="QR code" className="w-20 h-20 rounded-lg border border-gray-800 flex-shrink-0" />
              )}
              <div className="flex-1 min-w-0">
                <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                  <QrCode className="w-3 h-3" /> Share
                </h2>
                <code className="text-[10px] text-violet-300 break-all leading-relaxed">{shareUrl}</code>
              </div>
            </div>
            <button
              onClick={() => setShowEmbed(v => !v)}
              className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-300 transition-colors mb-2"
            >
              <Code2 className="w-3 h-3" />
              {showEmbed ? "Hide embed code" : "Get embed code"}
            </button>
            {showEmbed && (
              <div className="bg-gray-950 rounded-lg border border-gray-800 p-2">
                <code className="text-[10px] text-gray-400 break-all">{embedCode}</code>
                <button onClick={copyEmbed}
                  className="mt-2 w-full text-xs py-1 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-md transition-colors">
                  {embedCopied ? "✓ Copied!" : "Copy embed code"}
                </button>
              </div>
            )}
          </div>

          {/* Build your own CTA */}
          <div className="mt-auto pt-4 border-t border-gray-800">
            <p className="text-xs text-gray-500 mb-3">Build your own game with AI — free to start.</p>
            <Link
              to="/signup"
              className="block text-center py-2.5 px-4 bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold rounded-xl transition-colors"
            >
              Build on Forge →
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
