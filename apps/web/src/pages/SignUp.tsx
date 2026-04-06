import { useState, FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Gamepad2, Check } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";

export function SignUp() {
  const { signUp } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 8) { setError("Password must be at least 8 characters"); return; }
    setIsLoading(true);
    try {
      await signUp(email, password);
      navigate("/studio");
    } catch (err: any) {
      setError(err?.response?.data?.error || "Something went wrong");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="flex justify-center mb-8">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 bg-violet-600 rounded-xl flex items-center justify-center">
              <Gamepad2 className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-bold text-gray-100">Forge</span>
          </div>
        </div>

        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-8">
          <h1 className="text-xl font-bold text-gray-100 mb-1">Create your account</h1>
          <p className="text-sm text-gray-400 mb-6">Start building games for free</p>

          {/* Free plan features */}
          <div className="bg-violet-500/10 border border-violet-500/20 rounded-xl p-4 mb-6">
            <p className="text-xs font-semibold text-violet-400 mb-2">FREE PLAN INCLUDES</p>
            {["25 AI credits / month", "Web game export", "Unlimited projects"].map(f => (
              <div key={f} className="flex items-center gap-2 text-sm text-gray-300 mt-1">
                <Check className="w-3.5 h-3.5 text-violet-400 flex-shrink-0" />
                {f}
              </div>
            ))}
          </div>

          {error && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3 mb-4 text-sm text-red-400">
              {error}
            </div>
          )}

          <form onSubmit={onSubmit} className="flex flex-col gap-4">
            <Input label="Email" type="email" autoComplete="email" placeholder="you@example.com"
              value={email} onChange={e => setEmail(e.target.value)} required />
            <Input label="Password" type="password" autoComplete="new-password" placeholder="8+ characters"
              value={password} onChange={e => setPassword(e.target.value)} required />
            <Button type="submit" size="lg" isLoading={isLoading} className="w-full mt-2">
              Create free account
            </Button>
          </form>
        </div>

        <p className="text-center text-sm text-gray-500 mt-6">
          Already have an account?{" "}
          <Link to="/signin" className="text-violet-400 hover:text-violet-300 font-medium">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
