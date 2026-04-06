import { Link, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const PRIVACY = `
## Privacy Policy

**Last updated:** April 2026

### What we collect
- **Account data**: email address and hashed password when you register.
- **Game data**: game descriptions, generated GDDs, build logs, and score entries you create.
- **Usage data**: which pipeline stages run, token counts, and session start events — used only to improve the platform.
- **Payment data**: handled entirely by Stripe. We never see or store card numbers.

### How we use it
We use your data only to provide and improve the Forge service. We do not sell your data to third parties.

### Data retention
You may delete your account at any time from Settings. All associated data is permanently deleted within 30 days.

### Cookies
We use one session cookie to keep you logged in. No third-party tracking cookies.

### Contact
privacy@forge.dev
`;

const TERMS = `
## Terms of Service

**Last updated:** April 2026

### 1. The service
Forge is an AI-powered game development platform. You describe a game; our pipeline builds it. Games are built using GPT-4.1 and Phaser 3.

### 2. Your content
You own everything you create. By using Forge you grant us a license to host and serve your games.

### 3. Acceptable use
Do not use Forge to build games that contain illegal content, promote violence, or violate third-party IP rights.

### 4. No warranty
Forge is provided "as is". AI-generated content can contain errors. We do not guarantee that generated games will be bug-free or commercially viable.

### 5. Revenue share
When you monetise a game through Forge: store takes 30%, Forge takes 15% of the remainder, and you receive 85%.

### 6. Termination
We may suspend accounts that violate these terms. You may cancel at any time.

### 7. Governing law
These terms are governed by the laws of the State of Delaware, USA.

### Contact
legal@forge.dev
`;

function MarkdownSection({ md }: { md: string }) {
  const lines = md.trim().split("\n");
  return (
    <div className="prose prose-invert prose-sm max-w-none">
      {lines.map((line, i) => {
        if (line.startsWith("## "))  return <h1 key={i} className="text-2xl font-bold text-gray-100 mb-6">{line.slice(3)}</h1>;
        if (line.startsWith("### ")) return <h2 key={i} className="text-lg font-semibold text-gray-200 mt-8 mb-2">{line.slice(4)}</h2>;
        if (line.startsWith("**") && line.endsWith("**")) {
          return <p key={i} className="text-xs text-gray-500 mb-6 font-medium">{line.replace(/\*\*/g, "")}</p>;
        }
        if (line.trim() === "") return <div key={i} className="h-2" />;
        // Inline bold
        const parts = line.split(/(\*\*[^*]+\*\*)/g);
        return (
          <p key={i} className="text-sm text-gray-400 leading-relaxed">
            {parts.map((p, j) =>
              p.startsWith("**") ? <strong key={j} className="text-gray-200">{p.replace(/\*\*/g, "")}</strong> : p
            )}
          </p>
        );
      })}
    </div>
  );
}

export function Legal() {
  const { pathname } = useLocation();
  const isPrivacy = pathname.includes("privacy");
  const content   = isPrivacy ? PRIVACY : TERMS;

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 px-6 py-12">
      <div className="max-w-2xl mx-auto">
        <Link to="/" className="flex items-center gap-2 text-sm text-gray-500 hover:text-gray-300 mb-8 transition-colors">
          <ArrowLeft className="w-4 h-4" /> Back to Forge
        </Link>
        <MarkdownSection md={content} />
        <div className="mt-12 pt-6 border-t border-gray-800 flex gap-6 text-xs text-gray-600">
          <Link to="/privacy" className="hover:text-gray-400">Privacy Policy</Link>
          <Link to="/terms"   className="hover:text-gray-400">Terms of Service</Link>
          <Link to="/"        className="hover:text-gray-400">Home</Link>
        </div>
      </div>
    </div>
  );
}
