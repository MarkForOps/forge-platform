import { useState, useEffect } from "react";
import { Key, CheckCircle2, ExternalLink, X } from "lucide-react";
import { api } from "../../lib/api";
import { Button } from "./Button";
import { Input } from "./Input";

interface ApiKeyModalProps {
  /** When true, modal cannot be dismissed (no key configured yet) */
  required?: boolean;
  onClose?: () => void;
}

export function ApiKeyModal({ required = false, onClose }: ApiKeyModalProps) {
  const [apiKey, setApiKey] = useState("");
  const [hint, setHint] = useState<string | null>(null);
  const [configured, setConfigured] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    api.getApiKeyStatus()
      .then(r => {
        if (r.status === 200) {
          setConfigured(r.data.configured);
          setHint(r.data.hint);
        }
      })
      .catch(() => {});
  }, []);

  async function handleSave() {
    setError("");
    if (!apiKey.startsWith("sk-")) {
      setError("Key must start with sk-");
      return;
    }
    setIsLoading(true);
    try {
      const r = await api.saveApiKey(apiKey);
      if (r.status === 200) {
        setConfigured(true);
        setHint(r.data.hint);
        setApiKey("");
        setSuccess(true);
        setTimeout(() => {
          setSuccess(false);
          if (onClose) onClose();
        }, 1500);
      }
    } catch {
      setError("Failed to save key — check the API server is running.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-md bg-gray-900 border border-gray-700 rounded-2xl p-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-violet-600/20 rounded-lg flex items-center justify-center">
              <Key className="w-4 h-4 text-violet-400" />
            </div>
            <h2 className="text-base font-semibold text-gray-100">OpenAI API Key</h2>
          </div>
          {!required && onClose && (
            <button onClick={onClose} className="text-gray-500 hover:text-gray-300 transition-colors">
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Current status */}
        {configured && hint && (
          <div className="flex items-center gap-2 bg-green-500/10 border border-green-500/20 rounded-xl px-4 py-3 mb-4">
            <CheckCircle2 className="w-4 h-4 text-green-400 flex-shrink-0" />
            <span className="text-sm text-green-300">Key configured: <code className="font-mono">{hint}</code></span>
          </div>
        )}

        <p className="text-sm text-gray-400 mb-4">
          {configured
            ? "Update your OpenAI API key. The new key takes effect immediately — no server restart needed."
            : "Forge uses GPT-4o to build your games. Add your OpenAI key to enable the AI pipeline."}
        </p>

        <a
          href="https://platform.openai.com/api-keys"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-xs text-violet-400 hover:text-violet-300 mb-4 transition-colors"
        >
          Get a key at platform.openai.com <ExternalLink className="w-3 h-3" />
        </a>

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3 mb-4 text-sm text-red-400">
            {error}
          </div>
        )}

        {success && (
          <div className="bg-green-500/10 border border-green-500/30 rounded-lg px-4 py-3 mb-4 text-sm text-green-400 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> Key saved successfully!
          </div>
        )}

        <form onSubmit={e => { e.preventDefault(); handleSave(); }}>
          <Input
            label={configured ? "New API Key (optional)" : "API Key"}
            type="text"
            autoComplete="off"
            spellCheck={false}
            placeholder="sk-proj-..."
            value={apiKey}
            onChange={e => setApiKey(e.target.value)}
          />
          {/* Hidden submit so Enter key works */}
          <button type="submit" className="hidden" />
        </form>

        <div className="flex gap-3 mt-5">
          {!required && onClose && (
            <Button variant="secondary" className="flex-1" onClick={onClose}>
              Cancel
            </Button>
          )}
          <Button className="flex-1" onClick={handleSave} isLoading={isLoading} disabled={!apiKey}>
            Save Key
          </Button>
        </div>
      </div>
    </div>
  );
}
