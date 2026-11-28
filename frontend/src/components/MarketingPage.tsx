import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import "./MarketingPage.css";

type Page = "home" | "services" | "about";

const navigation = [
  { label: "Home", to: "/" },
  { label: "Methodology", to: "/methodology" },
  { label: "About", to: "/about" },
];

const services = [
  {
    number: "01",
    title: "Route alternatives",
    description: "Compare up to three driving routes between your origin and destination.",
    icon: "↗",
  },
  {
    number: "02",
    title: "Weather at checkpoints",
    description: "Review wind gusts, rain, and snow along each route. Load thresholds can raise checkpoint risk.",
    icon: "◉",
  },
  {
    number: "03",
    title: "48-hour heatmap",
    description: "Move through the forecast timeline to view weather risk over the next 48 hours.",
    icon: "⌁",
  },
];

function SiteHeader({ activePage }: { activePage: Page }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="wf-header">
      <nav className="wf-nav" aria-label="Main navigation">
        <Link className="wf-brand" to="/" aria-label="Wayfinder home" onClick={() => setMenuOpen(false)}>
          <span className="wf-brand-mark" aria-hidden="true">w</span>
          <span>wayfinder<span className="wf-brand-period">.</span></span>
        </Link>
        <button
          className="wf-menu-toggle"
          type="button"
          aria-expanded={menuOpen}
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span />
          <span />
        </button>
        <div className={`wf-nav-content${menuOpen ? " is-open" : ""}`}>
          <div className="wf-nav-links">
            {navigation.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                className={activePage === item.label.toLowerCase() ? "is-active" : ""}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </NavLink>
            ))}
          </div>
          <Link className="wf-nav-cta" to="/plan" onClick={() => setMenuOpen(false)}>
            Plan a trip <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </nav>
    </header>
  );
}

function SiteFooter() {
  return (
    <footer className="wf-footer">
      <Link className="wf-brand" to="/">
        <span className="wf-brand-mark" aria-hidden="true">w</span>
        <span>wayfinder<span className="wf-brand-period">.</span></span>
      </Link>
      <span>Weather data by Open-Meteo · Map data © OpenStreetMap contributors</span>
    </footer>
  );
}

function RouteIllustration() {
  return (
    <div className="wf-route-visual" aria-label="Illustration of a route and its weather checkpoints">
      <div className="wf-visual-topline">
        <span><i /> ROUTE OUTLOOK</span>
        <span className="wf-forecast-pill">48 H FORECAST</span>
      </div>
      <svg className="wf-route-map" viewBox="0 0 640 430" role="img" aria-labelledby="route-title">
        <title id="route-title">Illustrated route crossing a map with weather checkpoints</title>
        <path className="wf-map-water" d="M398 0c-27 70 13 96-20 150s-66 72-35 132 49 90 19 148h278V0z" />
        <path className="wf-map-park" d="M14 30h150v74H14zM226 24h92v62h-92zM40 265h120v106H40zM222 308h92v91h-92zM476 266h134v118H476z" />
        <g className="wf-map-grid">
          <path d="M0 128h640M0 220h640M0 390h640M182 0v430M350 0v430M470 0v430M594 0v430" />
          <path d="M0 52h640M0 342h640M82 0v430M267 0v430M414 0v430M544 0v430" />
        </g>
        <path className="wf-route-shadow" d="M100 332C165 315 171 215 263 231s104 67 166 4 59-140 121-158" />
        <path className="wf-route-line" d="M100 332C165 315 171 215 263 231s104 67 166 4 59-140 121-158" />
        <circle className="wf-checkpoint wf-checkpoint-green" cx="100" cy="332" r="10" />
        <circle className="wf-checkpoint wf-checkpoint-yellow" cx="263" cy="231" r="9" />
        <circle className="wf-checkpoint wf-checkpoint-orange" cx="429" cy="235" r="9" />
        <circle className="wf-checkpoint wf-checkpoint-green" cx="550" cy="77" r="10" />
        <g className="wf-map-label" transform="translate(55 354)">
          <rect width="92" height="28" rx="8" />
          <text x="12" y="18">START</text>
        </g>
        <g className="wf-map-label" transform="translate(495 34)">
          <rect width="108" height="28" rx="8" />
          <text x="12" y="18">DESTINATION</text>
        </g>
      </svg>
      <div className="wf-visual-card">
        <span className="wf-risk-icon">!</span>
        <div><strong>Checkpoint weather</strong><span>Wind, rain, and snow by location</span></div>
        <span className="wf-visual-arrow" aria-hidden="true">↗</span>
      </div>
      <span className="wf-map-note">Illustrative route view</span>
    </div>
  );
}

function HomePage() {
  return (
    <>
      <section className="wf-hero">
        <div className="wf-hero-copy">
          <p className="wf-eyebrow"><span /> FREIGHT ROUTE WEATHER ANALYSIS</p>
          <h1>Check the weather along your route.</h1>
          <p className="wf-hero-lede">
            Compare up to three driving routes with forecast conditions at checkpoints and on a 48-hour heatmap.
          </p>
          <div className="wf-hero-actions">
            <Link className="wf-button wf-button-dark" to="/plan">Plan a route <span aria-hidden="true">↗</span></Link>
            <a className="wf-text-link" href="#how-it-works">How it works <span aria-hidden="true">↓</span></a>
          </div>
          <div className="wf-hero-note">Wind, rain, and snow at route checkpoints</div>
        </div>
        <RouteIllustration />
      </section>

      <section className="wf-proof-strip" aria-label="Planning capabilities">
        <span>TRIP PLANNER</span>
        <div><strong>3</strong><span>routes per<br />trip</span></div>
        <div><strong>48<span>h</span></strong><span>forecast<br />heatmap</span></div>
        <div><strong>5</strong><span>weather risk<br />levels</span></div>
      </section>

      <section className="wf-section wf-how" id="how-it-works">
        <div className="wf-section-intro">
          <p className="wf-eyebrow">HOW IT WORKS</p>
          <h2>Route analysis in three steps.</h2>
        </div>
        <div className="wf-how-copy">
          <p>Enter a trip, compare the available routes, then inspect forecast risk by checkpoint and hour.</p>
          <Link className="wf-arrow-link" to="/services">View planner features <span aria-hidden="true">↗</span></Link>
        </div>
        <div className="wf-step-grid">
          {[
            ["01", "Enter trip details", "Set the origin, destination, departure time, and load."],
            ["02", "Compare routes", "Review distance, drive time, and checkpoint risk for each route."],
            ["03", "Check the forecast", "Use the heatmap timeline to inspect forecast risk by hour."],
          ].map(([number, title, description]) => (
            <article className="wf-step-card" key={number}>
              <span className="wf-step-number">{number}</span>
              <span className="wf-step-mark" aria-hidden="true">{number === "01" ? "⌖" : number === "02" ? "↗" : "⌁"}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="wf-cta-band">
        <div><p className="wf-eyebrow">TRIP PLANNER</p><h2>Compare route forecasts.</h2></div>
        <Link className="wf-button wf-button-light" to="/plan">Plan a route <span aria-hidden="true">↗</span></Link>
      </section>
    </>
  );
}

function ServicesPage() {
  return (
    <>
      <section className="wf-subpage-hero">
        <p className="wf-eyebrow"><span /> PLANNER FEATURES</p>
        <h1>Compare routes and <em>forecast risk.</em></h1>
        <p>The trip planner shows route alternatives, weather checkpoints, and a 48-hour heatmap.</p>
        <Link className="wf-button wf-button-dark" to="/plan">Open the trip planner <span aria-hidden="true">↗</span></Link>
      </section>
      <section className="wf-section wf-services-section">
        <div className="wf-section-intro">
          <p className="wf-eyebrow">IN THE TRIP PLANNER</p>
          <h2>Route and weather data.</h2>
        </div>
        <div className="wf-service-list">
          {services.map((service) => (
            <article className="wf-service-row" key={service.number}>
              <span className="wf-step-number">{service.number}</span>
              <span className="wf-service-icon" aria-hidden="true">{service.icon}</span>
              <div><h3>{service.title}</h3><p>{service.description}</p></div>
              <span className="wf-service-arrow" aria-hidden="true">↗</span>
            </article>
          ))}
        </div>
      </section>
      <p className="wf-disclaimer">Forecast risk is an estimate. Check official weather alerts and road restrictions before dispatch.</p>
    </>
  );
}

function AboutPage() {
  return (
    <>
      <section className="wf-subpage-hero wf-about-hero">
        <p className="wf-eyebrow"><span /> ABOUT WAYFINDER</p>
        <h1>Weather estimates for freight routes.</h1>
        <p>Wayfinder compares driving routes and estimates weather risk at checkpoints along each route.</p>
        <Link className="wf-button wf-button-dark" to="/plan">Open the trip planner <span aria-hidden="true">↗</span></Link>
      </section>
      <section className="wf-about-values">
        <article><span>01 / WEATHER INPUTS</span><h2>Wind, rain, and snow.</h2><p>Risk estimates use forecast wind gusts, rain, and snowfall at checkpoints along the route.</p></article>
        <article><span>02 / ROUTE DATA</span><h2>Car-based drive times.</h2><p>Route durations do not account for truck-specific speeds, hours-of-service breaks, or rest stops.</p></article>
        <article><span>03 / USE WITH CARE</span><h2>Forecasts are estimates.</h2><p>Check official weather alerts, road restrictions, and local guidance before making dispatch decisions.</p></article>
      </section>
      <section className="wf-cta-band">
        <div><p className="wf-eyebrow">TRIP PLANNER</p><h2>Review a route.</h2></div>
        <Link className="wf-button wf-button-light" to="/plan">Plan a route <span aria-hidden="true">↗</span></Link>
      </section>
    </>
  );
}

export function MarketingPage({ page }: { page: Page }) {
  return (
    <div className="wf-site">
      <SiteHeader activePage={page} />
      <main>
        {page === "home" && <HomePage />}
        {page === "services" && <ServicesPage />}
        {page === "about" && <AboutPage />}
      </main>
      <SiteFooter />
    </div>
  );
}
