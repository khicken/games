// Privacy policy and credits for CWRU Simulator.

export const metadata = { title: "Privacy · CWRU Simulator" };

export default function Privacy() {
  return (
    <main style={{ maxWidth: "42rem", margin: "0 auto", padding: "4rem 1.5rem", lineHeight: 1.65, color: "#e8eef7", background: "#0b1530", minHeight: "100vh" }}>
      <h1 className="font-display" style={{ fontSize: "2.2rem", marginBottom: "1.5rem" }}>Privacy</h1>
      <p>CWRU Simulator is an unofficial student project by Kaleb Kim. Not affiliated with Case Western Reserve University. There are no accounts and nothing to sign in to.</p>

      <h2 style={{ fontSize: "1.2rem", marginTop: "2rem" }}>Playing</h2>
      <p>The game connects players directly to each other (peer to peer) to share positions, names, avatars, emotes, chat and optional voice. Your settings and character are saved only in your browser. Chat and voice are not recorded.</p>

      <h2 style={{ fontSize: "1.2rem", marginTop: "2rem" }}>Map data</h2>
      <p>
        © <a href="https://www.openstreetmap.org/copyright" style={{ color: "#a6d2e6" }}>OpenStreetMap contributors</a>, under the Open Database License.
      </p>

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
