import { LoginForm } from "./login-form";
export default function LoginPage() {
  return (
    <main id="main" className="login">
      <a href="/" className="wordmark">
        ✳ Agent Prompts <em>hub</em>
      </a>
      <div>
        <div className="eyebrow">PRIVATE WORKSPACE</div>
        <h1>
          Welcome back<span>.</span>
        </h1>
        <p>Sign in to access your prompt collection.</p>
        <LoginForm />
      </div>
    </main>
  );
}
