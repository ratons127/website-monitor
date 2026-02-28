import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Activity, Shield, Globe, Zap, ArrowLeft } from "lucide-react";

export default function AuthPage() {
  const { login } = useAuth();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [view, setView] = useState<"login" | "forgot" | "reset">("login");

  const [loginEmail, setLoginEmail] = useState("admin@zenexcloud.com");
  const [loginPassword, setLoginPassword] = useState("admin123");

  const [forgotEmail, setForgotEmail] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [resetConfirm, setResetConfirm] = useState("");

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      await login(loginEmail, loginPassword);
    } catch (err: any) {
      toast({ title: "Login failed", description: err.message, variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: forgotEmail }),
      });
      const data = await res.json();
      if (res.ok) {
        toast({ title: "Check your email", description: "If that email exists, a reset token has been sent" });
        setView("reset");
      } else {
        toast({ title: "Error", description: data.message, variant: "destructive" });
      }
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetPassword !== resetConfirm) {
      toast({ title: "Error", description: "Passwords do not match", variant: "destructive" });
      return;
    }
    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: resetToken, password: resetPassword }),
      });
      const data = await res.json();
      if (res.ok) {
        toast({ title: "Password reset", description: "Your password has been reset. You can now sign in." });
        setView("login");
        setResetToken("");
        setResetPassword("");
        setResetConfirm("");
      } else {
        toast({ title: "Error", description: data.message, variant: "destructive" });
      }
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex" data-testid="auth-page">
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-md bg-primary flex items-center justify-center">
              <Activity className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">ZenexCloud</h1>
              <p className="text-xs text-muted-foreground">Uptime Monitor</p>
            </div>
          </div>

          {view === "login" && (
            <Card>
              <CardHeader>
                <CardTitle>Welcome back</CardTitle>
                <CardDescription>Sign in to your account to continue monitoring</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="login-email">Email</Label>
                    <Input
                      id="login-email"
                      type="email"
                      placeholder="you@example.com"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      required
                      data-testid="input-login-email"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="login-password">Password</Label>
                    <Input
                      id="login-password"
                      type="password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      required
                      data-testid="input-login-password"
                    />
                  </div>
                  <Button type="submit" className="w-full" disabled={isLoading} data-testid="button-login">
                    {isLoading ? "Signing in..." : "Sign In"}
                  </Button>
                  <div className="text-center">
                    <button
                      type="button"
                      className="text-xs text-primary hover:underline"
                      onClick={() => setView("forgot")}
                      data-testid="link-forgot-password"
                    >
                      Forgot your password?
                    </button>
                  </div>
                  <p className="text-xs text-center text-muted-foreground mt-2">
                    Demo: admin@zenexcloud.com / admin123
                  </p>
                </form>
              </CardContent>
            </Card>
          )}

          {view === "forgot" && (
            <Card>
              <CardHeader>
                <CardTitle>Forgot Password</CardTitle>
                <CardDescription>Enter your email to receive a password reset token</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleForgotPassword} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="forgot-email">Email</Label>
                    <Input
                      id="forgot-email"
                      type="email"
                      placeholder="you@example.com"
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      required
                      data-testid="input-forgot-email"
                    />
                  </div>
                  <Button type="submit" className="w-full" disabled={isLoading} data-testid="button-send-reset">
                    {isLoading ? "Sending..." : "Send Reset Token"}
                  </Button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="text-xs text-primary hover:underline flex items-center gap-1"
                      onClick={() => setView("login")}
                      data-testid="link-back-login"
                    >
                      <ArrowLeft className="w-3 h-3" /> Back to Sign In
                    </button>
                    <span className="text-xs text-muted-foreground">|</span>
                    <button
                      type="button"
                      className="text-xs text-primary hover:underline"
                      onClick={() => setView("reset")}
                      data-testid="link-have-token"
                    >
                      I have a reset token
                    </button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {view === "reset" && (
            <Card>
              <CardHeader>
                <CardTitle>Reset Password</CardTitle>
                <CardDescription>Enter the token from your email and set a new password</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleResetPassword} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="reset-token">Reset Token</Label>
                    <Input
                      id="reset-token"
                      placeholder="Paste the token from your email"
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      required
                      data-testid="input-reset-token"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="reset-password">New Password</Label>
                    <Input
                      id="reset-password"
                      type="password"
                      placeholder="Min 6 characters"
                      value={resetPassword}
                      onChange={(e) => setResetPassword(e.target.value)}
                      required
                      data-testid="input-reset-password"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="reset-confirm">Confirm Password</Label>
                    <Input
                      id="reset-confirm"
                      type="password"
                      placeholder="Confirm new password"
                      value={resetConfirm}
                      onChange={(e) => setResetConfirm(e.target.value)}
                      required
                      data-testid="input-reset-confirm"
                    />
                  </div>
                  <Button type="submit" className="w-full" disabled={isLoading} data-testid="button-reset-password">
                    {isLoading ? "Resetting..." : "Reset Password"}
                  </Button>
                  <button
                    type="button"
                    className="text-xs text-primary hover:underline flex items-center gap-1"
                    onClick={() => setView("login")}
                    data-testid="link-back-login-from-reset"
                  >
                    <ArrowLeft className="w-3 h-3" /> Back to Sign In
                  </button>
                </form>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <div className="hidden lg:flex flex-1 bg-primary/5 items-center justify-center p-12">
        <div className="max-w-lg">
          <h2 className="text-3xl font-bold mb-4 tracking-tight">
            Monitor your websites with confidence
          </h2>
          <p className="text-muted-foreground mb-8 text-lg leading-relaxed">
            Real-time uptime monitoring, SSL certificate tracking, and instant alerts when your sites go down.
          </p>
          <div className="space-y-4">
            {[
              { icon: Globe, title: "Global Monitoring", desc: "Check your sites every 60 seconds" },
              { icon: Shield, title: "SSL Tracking", desc: "Know when certificates expire" },
              { icon: Zap, title: "Instant Alerts", desc: "Get notified the moment a site goes down" },
            ].map((feature) => (
              <div key={feature.title} className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-md bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <feature.icon className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <h3 className="font-medium text-sm">{feature.title}</h3>
                  <p className="text-sm text-muted-foreground">{feature.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
