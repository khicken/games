// Privacy policy for CWRU Simulator, linked from the Google sign-in consent screen.

export const metadata = { title: "Privacy · CWRU Simulator" };

export default function Privacy() {
  return (
    <main style={{ maxWidth: "42rem", margin: "0 auto", padding: "4rem 1.5rem", lineHeight: 1.65, color: "#e8eef7", background: "#0b1530", minHeight: "100vh" }}>
      <h1 className="font-display" style={{ fontSize: "2.2rem", marginBottom: "1.5rem" }}>Privacy</h1>
      <p>CWRU Simulator is an unofficial fan project by Kaleb Kim. It is not affiliated with Case Western Reserve University.</p>

      <h2 style={{ fontSize: "1.2rem", marginTop: "2rem" }}>Signing in with your Case account</h2>
      <p>Signing in is optional. If you sign in with Google, the game only accepts verified @case.edu accounts and asks Google for your name, email address and profile picture.</p>
      <ul>
        <li>The server checks the sign-in with Google, then stores your name, your Case ID (the part of your email before @case.edu) and your picture link in a signed cookie on your device for 30 days.</li>
        <li>Your email address is not stored and is never shown to other players.</li>
        <li>Other players only see your display name and a &quot;Case&quot; badge.</li>
        <li>There is no database: nothing about you is kept on a server. Signing out deletes the cookie.</li>
      </ul>

      <h2 style={{ fontSize: "1.2rem", marginTop: "2rem" }}>Playing</h2>
      <p>The game connects players directly to each other (peer to peer) to share positions, names, avatars, emotes, chat and optional voice. Your settings and character are saved only in your browser. Chat and voice are not recorded.</p>

      <h2 style={{ fontSize: "1.2rem", marginTop: "2rem" }}>Contact</h2>
      <p>
        Questions: open an issue at <a href="https://github.com/khicken/games" style={{ color: "#a6d2e6" }}>github.com/khicken/games</a>.
      </p>
      <p style={{ marginTop: "2rem" }}>
        <a href="/cwru" style={{ color: "#a6d2e6" }}>Back to the game</a>
      </p>
    </main>
  );
}
