import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  signInWithGoogle,
  signInWithEmail,
  signUpWithEmail,
} from "../firebase/auth";

export default function LoginPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [mode, setMode] = useState<"signin" | "signup">("signin");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");

  const handleGoogleSignIn = async () => {
    try {
      setLoading(true);
      setError(null);
      await signInWithGoogle();
      navigate("/lobby");
    } catch (err: any) {
      setError(err.message || "Failed to sign in with Google");
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setError("Please fill in all fields");
      return;
    }
    if (mode === "signup" && !displayName.trim()) {
      setError("Please enter your display name");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters");
      return;
    }
    try {
      setLoading(true);
      setError(null);
      if (mode === "signup") {
        await signUpWithEmail(email, password, displayName);
      } else {
        await signInWithEmail(email, password);
      }
      navigate("/lobby");
    } catch (err: any) {
      setError(err.message || "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl px-6 py-8 sm:px-8 sm:py-10">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center p-5 bg-gradient-to-br from-[#1E90FF] to-[#0066CC] rounded-2xl shadow-lg mb-5">
            <span className="text-5xl">🎮</span>
          </div>
          <h1 className="text-3xl font-extrabold text-slate-800 mb-2">
            Tic-Tac-Toe
          </h1>
          <p className="text-slate-500 text-sm">Multiplayer • Real-time • Free</p>
        </div>

        {/* Tab */}
        <div className="flex gap-2 mb-6 bg-slate-100 rounded-xl p-1">
          {["signin", "signup"].map((m) => (
            <button
              key={m}
              onClick={() => setMode(m as "signin" | "signup")}
              className={`flex-1 py-2.5 rounded-lg font-semibold text-sm transition-all ${
                mode === m
                  ? "bg-white text-slate-800 shadow"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              {m === "signin" ? "Sign In" : "Sign Up"}
            </button>
          ))}
        </div>

        {/* Form */}
        <form onSubmit={handleEmailAuth} className="space-y-4 mb-6">
          {mode === "signup" && (
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Display Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your name"
                className="w-full px-4 py-3 border rounded-xl focus:border-[#1E90FF] focus:ring-2 focus:ring-[#1E90FF]/30 text-slate-800 transition-all"
                disabled={loading}
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-4 py-3 border rounded-xl focus:border-[#1E90FF] focus:ring-2 focus:ring-[#1E90FF]/30 text-slate-800 transition-all"
              disabled={loading}
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-4 py-3 border rounded-xl focus:border-[#1E90FF] focus:ring-2 focus:ring-[#1E90FF]/30 text-slate-800 transition-all"
              disabled={loading}
              minLength={6}
            />
            {mode === "signup" && (
              <p className="text-xs text-slate-500 mt-1">At least 6 characters</p>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className={`w-full bg-gradient-to-r from-[#1E90FF] to-[#0066CC] text-white font-semibold py-3.5 rounded-xl
              flex items-center justify-center gap-2 transition-all
              ${loading
                ? "opacity-60 cursor-not-allowed"
                : "hover:scale-[1.02] hover:shadow-lg"
              }`}
          >
            {loading ? (
              <>
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span className="animate-pulse">Please wait...</span>
              </>
            ) : (
              <span>{mode === "signin" ? "Sign In" : "Create Account"}</span>
            )}
          </button>
        </form>

        {/* Divider */}
        <div className="relative mb-6">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-slate-200"></div>
          </div>
          <div className="relative flex justify-center text-sm">
            <span className="px-3 bg-white text-slate-500">Or continue with</span>
          </div>
        </div>

        {/* Google */}
        <button
          onClick={handleGoogleSignIn}
          disabled={loading}
          className={`w-full bg-white border border-slate-200 text-slate-700 font-semibold py-3.5 rounded-xl
            flex items-center justify-center gap-3 transition-all
            ${loading
              ? "opacity-60 cursor-not-allowed"
              : "hover:bg-slate-50 hover:shadow-md"
            }`}
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
          </svg>
          <span>Google</span>
        </button>

        {/* Features */}
        <div className="grid grid-cols-4 gap-2 mt-6">
          {[
            { icon: "👥", label: "Friends" },
            { icon: "🎲", label: "Random" },
            { icon: "💬", label: "Chat" },
            { icon: "👁️", label: "Watch" },
          ].map((f, i) => (
            <div
              key={i}
              className="flex flex-col items-center gap-1 bg-white border border-slate-200 text-slate-600 rounded-lg py-2"
            >
              <span className="text-xl">{f.icon}</span>
              <span className="text-xs">{f.label}</span>
            </div>
          ))}
        </div>

        {/* Error */}
        {error && (
          <div className="mt-6 p-4 bg-red-50 border-l-4 border-red-500 text-red-700 rounded-lg text-sm animate-shake">
            <p className="font-bold mb-1">⚠️ Error</p>
            <p>{error}</p>
          </div>
        )}

        {/* Footer */}
        <p className="mt-6 text-center text-xs text-slate-400">
          By {mode === "signin" ? "signing in" : "creating an account"}, you agree to our{" "}
          <a href="#" className="underline hover:text-slate-500">Terms</a> &{" "}
          <a href="#" className="underline hover:text-slate-500">Privacy</a>.
        </p>
      </div>
    </div>
  );
}
