export default function PageShell({ title, children }) {
  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <p className="app-kicker">The Hong Kong Polytechnic University</p>
          <p className="app-product">Privacy-Preserving Job Application System</p>
        </div>
        <nav className="app-nav" aria-label="Pages">
          <a href="/university">University page</a>
          <a href="/student">Student page</a>
          <a href="/employer">Employer page</a>
        </nav>
      </header>
      <main className="app-main">
        <h1>{title}</h1>
        {children}
      </main>
    </div>
  )
}