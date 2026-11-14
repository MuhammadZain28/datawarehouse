import React, { useState } from "react";
import { Lock, LogIn, AlertCircle } from "lucide-react";
import { api } from "../api/client";

interface Props {
  onSuccess: (admin: any) => void;
}

export const LoginModal: React.FC<Props> = ({ onSuccess }) => {
  const [identifier, setIdentifier] = useState("admin");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await api.login(identifier, password);
      onSuccess(res.admin);
    } catch (err: any) {
      setError(err.message || "Failed to log in");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/65 flex items-center justify-center z-50">
      <div className="card w-full max-w-[400px] p-8 shadow-lg">
        <div className="text-center mb-6">
          <div className="w-[48px] h-[48px] rounded-full bg-blue-50 text-primary flex items-center justify-center mx-auto mb-3">
            <Lock size={24} />
          </div>
          <h2 className="text-[1.35rem] font-bold tracking-tight">Sign In to DWBI</h2>
          <p className="text-text-muted text-sm">School Data Warehouse & Analytics System</p>
        </div>

        {error && (
          <div className="px-3 py-3.5 bg-danger-bg text-danger rounded-sm text-sm flex items-center gap-2 mb-4">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label className="block text-sm font-semibold mb-1.5">Username or Email</label>
            <input
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              required
              className="w-full px-3 py-2.5 rounded-sm border border-border-color text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold mb-1.5">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              placeholder="Enter admin password"
              className="w-full px-3 py-2.5 rounded-sm border border-border-color text-sm"
            />
          </div>

          <button type="submit" className="btn btn-primary mt-2 py-3" disabled={loading}>
            <LogIn size={16} />
            {loading ? "Authenticating..." : "Sign In"}
          </button>
        </form>
      </div>
    </div>
  );
};

